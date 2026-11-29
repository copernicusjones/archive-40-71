"""Edition holds — reserve a number before checkout, release it if the buyer walks away.

Why this exists: Stripe takes the money before we ever see the buyer. If the last copy of an
edition is in two carts at once, the second payment must never produce a second print. So a
number is held the moment a checkout session is created, with a TTL, and released the moment
Stripe says the session expired or was abandoned.

States on an editions row:
  held        number is reserved for one open checkout session, expires_at is set
  sold        payment confirmed, order is in the queue
  released    buyer walked away, number is free again (row kept for audit)
"""
from __future__ import annotations

import os
import sqlite3
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fulfil import TIERS, connect  # noqa: E402

HOLD_TTL_MIN = int(os.environ.get("FULFIL_HOLD_TTL_MIN", "35"))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def ensure_columns(con: sqlite3.Connection) -> None:
    cols = {r[1] for r in con.execute("PRAGMA table_info(editions)")}
    if "expires_at" not in cols:
        con.execute("ALTER TABLE editions ADD COLUMN expires_at TEXT")
    if "session_key" not in cols:
        con.execute("ALTER TABLE editions ADD COLUMN session_key TEXT")
    con.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS editions_session_key"
        " ON editions(session_key) WHERE session_key IS NOT NULL"
    )


def sweep(con: sqlite3.Connection) -> int:
    """Free every held number whose TTL has passed. Returns how many were released."""
    cutoff = _now().isoformat(timespec="seconds")
    cur = con.execute(
        "UPDATE editions SET status='released', session_key=NULL, expires_at=NULL"
        " WHERE status='held' AND expires_at IS NOT NULL AND expires_at < ?", (cutoff,)
    )
    return cur.rowcount or 0


def hold(con: sqlite3.Connection, plate: str, tier: str, session_key: str) -> dict:
    """Take the lowest free number for this plate+tier. Idempotent per session_key."""
    if tier not in TIERS:
        raise ValueError(f"unknown tier {tier!r}")
    cap = TIERS[tier]["edition"]
    ensure_columns(con)
    con.execute("BEGIN IMMEDIATE")
    try:
        existing = con.execute(
            "SELECT number, status, expires_at FROM editions WHERE session_key=?", (session_key,)
        ).fetchone()
        if existing and existing[1] in ("held", "sold"):
            con.execute("COMMIT")
            return {"status": existing[1], "number": existing[0], "cap": cap, "reused": True}

        cutoff = _now().isoformat(timespec="seconds")
        con.execute("UPDATE editions SET status='released'"
                    " WHERE plate=? AND tier=? AND status='held' AND expires_at < ?",
                    (plate, tier, cutoff))
        taken = {r[0] for r in con.execute(
            "SELECT number FROM editions WHERE plate=? AND tier=? AND status IN ('held','sold')",
            (plate, tier))}
        free = next((n for n in range(1, cap + 1) if n not in taken), None)
        if free is None:
            con.execute("COMMIT")
            return {"status": "sold_out", "cap": cap}
        exp = (_now() + timedelta(minutes=HOLD_TTL_MIN)).isoformat(timespec="seconds")
        rearm = con.execute(
            "SELECT id FROM editions WHERE plate=? AND tier=? AND number=? AND status='released'",
            (plate, tier, free)).fetchone()
        if rearm:
            con.execute(
                "UPDATE editions SET status='held', session_key=?, expires_at=?, order_ref=?,"
                " buyer_email=NULL, session_id=NULL, vendor_id=NULL WHERE id=?",
                (session_key, exp, f"HOLD-{session_key}", rearm[0]))
        else:
            con.execute(
                "INSERT INTO editions (plate,tier,number,cap,order_ref,buyer_email,session_id,status,"
                "created_at,expires_at,session_key) VALUES (?,?,?,?,?,?,?,'held',?,?,?)",
                (plate, tier, free, cap, f"HOLD-{session_key}", None, None,
                 _now().isoformat(timespec="seconds"), exp, session_key),
            )
        con.execute("COMMIT")
        return {"status": "held", "number": free, "cap": cap, "expires_at": exp}
    except Exception:
        if con.in_transaction:
            con.execute("ROLLBACK")
        raise


def release(con: sqlite3.Connection, session_key: str) -> dict:
    ensure_columns(con)
    con.execute("BEGIN IMMEDIATE")
    try:
        row = con.execute("SELECT number, status FROM editions WHERE session_key=?", (session_key,)).fetchone()
        if not row:
            con.execute("COMMIT")
            return {"status": "no_hold"}
        if row[1] == "sold":
            con.execute("COMMIT")
            return {"status": "already_sold", "number": row[0]}
        con.execute("UPDATE editions SET status='released', session_key=NULL, expires_at=NULL"
                    " WHERE session_key=?", (session_key,))
        con.execute("COMMIT")
        return {"status": "released", "number": row[0]}
    except Exception:
        if con.in_transaction:
            con.execute("ROLLBACK")
        raise


def confirm(con: sqlite3.Connection, session_key: str, order_ref: str, buyer_email: str | None) -> dict:
    """Payment landed: turn the hold into a sale."""
    ensure_columns(con)
    con.execute("BEGIN IMMEDIATE")
    try:
        row = con.execute("SELECT number FROM editions WHERE session_key=? AND status='held'",
                          (session_key,)).fetchone()
        if row:
            con.execute(
                "UPDATE editions SET status='sold', order_ref=?, buyer_email=?, expires_at=NULL"
                " WHERE session_key=? AND status='held'",
                (order_ref, buyer_email, session_key))
            con.execute("COMMIT")
            return {"status": "sold", "number": row[0]}
        con.execute("COMMIT")
        return {"status": "no_hold"}
    except Exception:
        if con.in_transaction:
            con.execute("ROLLBACK")
        raise


def selftest() -> int:
    import tempfile
    tmp = os.path.join(tempfile.mkdtemp(prefix="holds-"), "h.sqlite3")
    con = connect(tmp)
    ensure_columns(con)
    fails = []

    a = hold(con, "p", "20x30", "sess-a")
    b = hold(con, "p", "20x30", "sess-b")
    if (a.get("number"), b.get("number")) != (1, 2):
        fails.append(f"concurrent holds got {a} {b}")
    again = hold(con, "p", "20x30", "sess-a")
    if not again.get("reused") or again.get("number") != 1:
        fails.append(f"re-hold of same session allocated a new number: {again}")

    # expire sess-b and sweep: its number must come back
    con.execute("UPDATE editions SET expires_at='2000-01-01T00:00:00+00:00' WHERE session_key='sess-b'")
    freed = sweep(con)
    if freed != 1:
        fails.append(f"sweep released {freed} rows, expected 1")
    c = hold(con, "p", "20x30", "sess-c")
    if c.get("number") != 2:
        fails.append(f"released number not reused: {c}")
    rows = con.execute("SELECT COUNT(*) FROM editions WHERE plate='p' AND tier='20x30'").fetchone()[0]
    if rows != 2:
        fails.append(f"number reuse created {rows} rows, expected 2")



    # release path
    r = release(con, "sess-c")
    if r.get("status") != "released":
        fails.append(f"release failed: {r}")

    # confirm turns a hold into a sale and cannot be re-released
    conf = confirm(con, "sess-a", "cs_test_a", "x@y.z")
    if conf != {"status": "sold", "number": 1}:
        fails.append(f"confirm failed: {conf}")
    rel = release(con, "sess-a")
    if rel.get("status") != "already_sold":
        fails.append(f"sold row was released: {rel}")

    # cap is respected with holds in play
    live_before = con.execute("SELECT COUNT(*) FROM editions WHERE plate='p' AND tier='20x30'"
                              " AND status IN ('held','sold')").fetchone()[0]
    taken = 0
    for i in range(100):
        r = hold(con, "p", "20x30", f"fill-{i}")
        if r.get("status") == "sold_out":
            break
        taken += 1
    if live_before + taken != 10:
        fails.append(f"cap filled at {live_before + taken} live numbers, expected 10")

    con.close()
    if fails:
        print("HOLDS SELFTEST FAILED")
        for f in fails:
            print("  -", f)
        return 1
    print("HOLDS SELFTEST PASSED: concurrent holds, TTL sweep, number reuse without duplicate rows, "
          "release, confirm, cap")
    return 0


if __name__ == "__main__":
    sys.exit(selftest())
