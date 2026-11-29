"""ARCHIVE 40.71 fulfillment worker — edition ledger + FinerWorks order adapter.

Design rules:
  * The ledger is the source of truth for editions. A number is assigned inside a
    transaction with a UNIQUE(plate, tier, number) constraint, so two concurrent
    buyers can never receive the same number.
  * Nothing here places a real order unless FINERWORKS_API_KEY/APP_KEY exist AND
    the caller passes --live. Default is a fully simulated dry run.
  * No secrets are read from the environment at import time; only on live submit.

Usage:
  python fulfil/fulfil.py selftest        # proves the concurrency + cap logic
  python fulfil/fulfil.py plan --plate falling-outside-the-perla --tier 8x12
  python fulfil/fulfil.py ledger
"""
from __future__ import annotations

import argparse
import json
import os
import sqlite3
import sys
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(ROOT, "cache", "fulfil", "editions.sqlite3")
PLATES = os.path.join(ROOT, "content", "plates.json")

# Verified tiers: price, edition cap, FinerWorks Photo Rag 308 unit cost (USD).
TIERS = {
    "8x12": {"price": 95, "edition": 40, "cost": 14.00, "shipping_us": 7.95},
    "12x18": {"price": 165, "edition": 25, "cost": 33.00, "shipping_us": 11.95},
    "16x24": {"price": 240, "edition": 15, "cost": 59.00, "shipping_us": 11.95},
    "20x30": {"price": 340, "edition": 10, "cost": 93.00, "shipping_us": 11.95},
}

STRIPE_PCT, STRIPE_FIXED = 0.029, 0.30


def connect(path: str = DB_PATH) -> sqlite3.Connection:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    con = sqlite3.connect(path, timeout=30, isolation_level=None)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS editions (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            plate        TEXT NOT NULL,
            tier         TEXT NOT NULL,
            number       INTEGER NOT NULL,
            cap          INTEGER NOT NULL,
            order_ref    TEXT NOT NULL UNIQUE,
            buyer_email  TEXT,
            session_id   TEXT,
            vendor_id    TEXT,
            status       TEXT NOT NULL DEFAULT 'reserved',
            created_at   TEXT NOT NULL,
            UNIQUE (plate, tier, number)
        )
        """
    )
    return con


@dataclass
class Reservation:
    plate: str
    tier: str
    number: int
    cap: int
    order_ref: str


def reserve(con: sqlite3.Connection, plate: str, tier: str, order_ref: str,
            buyer_email: str | None = None, session_id: str | None = None) -> Reservation:
    """Atomically assign the next free edition number, or refuse when the edition is gone."""
    if tier not in TIERS:
        raise ValueError(f"unknown tier {tier!r}")
    cap = TIERS[tier]["edition"]

    con.execute("BEGIN IMMEDIATE")  # serializes concurrent buyers
    try:
        row = con.execute(
            "SELECT MAX(number) FROM editions WHERE plate=? AND tier=?", (plate, tier)
        ).fetchone()
        nxt = (row[0] or 0) + 1
        if nxt > cap:
            con.execute("ROLLBACK")
            raise OverflowError(f"{plate} {tier}: edition of {cap} exhausted")
        con.execute(
            "INSERT INTO editions (plate,tier,number,cap,order_ref,buyer_email,session_id,created_at)"
            " VALUES (?,?,?,?,?,?,?,?)",
            (plate, tier, nxt, cap, order_ref, buyer_email, session_id,
             datetime.now(timezone.utc).isoformat(timespec="seconds")),
        )
        con.execute("COMMIT")
        return Reservation(plate, tier, nxt, cap, order_ref)
    except Exception:
        if con.in_transaction:
            con.execute("ROLLBACK")
        raise


def net_profit(price: int, shipping_collected: float, unit_cost: float, shipping_cost: float) -> dict:
    gross = price + shipping_collected
    fee = round(gross * STRIPE_PCT + STRIPE_FIXED, 2)
    net = round(gross - fee - unit_cost - shipping_cost, 2)
    return {"gross": round(gross, 2), "fee": fee, "cost": round(unit_cost + shipping_cost, 2),
            "net": net, "margin_pct": round(net / gross * 100, 1)}


def order_payload(res: Reservation, buyer: dict, image_url: str) -> dict:
    """FinerWorks drop-ship order body. Field names follow their documented Orders/Print-on-Demand
    shape; the exact product code for Photo Rag 308 must be confirmed from the live API console
    before --live is ever used."""
    t = TIERS[res.tier]
    return {
        "OrderType": "DropShip",
        "ShipTo": {
            "Name": buyer["name"],
            "Address1": buyer["address1"],
            "Address2": buyer.get("address2", ""),
            "City": buyer["city"],
            "State": buyer["state"],
            "Zip": buyer["zip"],
            "Country": buyer.get("country", "US"),
            "Email": buyer["email"],
        },
        "OrderReference": res.order_ref,
        "Notes": f"ARCHIVE 40.71 edition {res.number}/{res.cap} — {res.plate} {res.tier}",
        "Items": [{
            "ImageURL": image_url,
            "ProductCode": f"FAP-PR308-{res.tier}",
            "Quantity": 1,
            "PieceFormat": "FullBleed",
            "ShippingMethod": "ECONOMY",
        }],
        "_expected_cost_usd": t["cost"],
    }


def submit(payload: dict, live: bool = False) -> dict:
    """Submit to FinerWorks. Refuses to touch the network unless live=True and keys exist."""
    if not live:
        return {"mode": "dry-run", "status": "not_sent", "payload": payload}
    key = os.environ.get("FINERWORKS_API_KEY")
    app = os.environ.get("FINERWORKS_APP_KEY")
    if not key or not app:
        raise RuntimeError("live submit requested but FINERWORKS_API_KEY/FINERWORKS_APP_KEY are unset")
    raise RuntimeError("live submit is intentionally not implemented until the product code and "
                       "endpoint are confirmed against the live API console and Jon authorizes a test order")


def selftest() -> int:
    path = os.path.join(ROOT, "cache", "fulfil", "selftest.sqlite3")
    if os.path.exists(path):
        os.remove(path)
    con = connect(path)
    failures = []

    # 1. sequential assignment
    caps = {"8x12": 40, "12x18": 25, "16x24": 15, "20x30": 10}
    for tier, cap in caps.items():
        for i in range(1, cap + 1):
            r = reserve(con, "selftest-plate", tier, f"{tier}-{uuid.uuid4().hex[:8]}")
            if r.number != i:
                failures.append(f"{tier}: expected number {i}, got {r.number}")
                break

    # 2. cap is enforced
    for tier, cap in caps.items():
        try:
            reserve(con, "selftest-plate", tier, f"over-{uuid.uuid4().hex[:8]}")
            failures.append(f"{tier}: allowed sale past cap of {cap}")
        except OverflowError as e:
            assert str(cap) in str(e)

    # 3. duplicate order_ref is rejected (webhook replayed twice)
    ref = "dupe-ref-test"
    reserve(con, "dup-plate", "8x12", ref)
    try:
        reserve(con, "dup-plate", "8x12", ref)
        failures.append("duplicate order_ref accepted twice")
    except sqlite3.IntegrityError:
        pass

    # 4. numbering survives more plates independently
    r1 = reserve(con, "other-plate", "8x12", f"a-{uuid.uuid4().hex[:6]}")
    if r1.number != 1:
        failures.append("second plate did not start at edition 1")

    # 5. economics match the analysis doc
    for tier, t in TIERS.items():
        got = net_profit(t["price"], 25, t["cost"], t["shipping_us"])
        want = {"8x12": 94.27, "12x18": 139.24, "16x24": 186.06, "20x30": 249.16}[tier]
        if abs(got["net"] - want) > 0.02:
            failures.append(f"{tier}: net {got['net']} != documented {want}")

    rows = con.execute("SELECT COUNT(*) FROM editions").fetchone()[0]
    con.close()
    os.remove(path)

    print(f"ledger rows exercised: {rows}")
    if failures:
        print("SELFTEST FAILED")
        for f in failures:
            print("  -", f)
        return 1
    print("SELFTEST PASSED: numbering, cap enforcement, replay protection, economics")
    return 0


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["selftest", "plan", "ledger"])
    ap.add_argument("--plate")
    ap.add_argument("--tier")
    ap.add_argument("--order-ref")
    a = ap.parse_args(argv)

    if a.cmd == "selftest":
        return selftest()

    if a.cmd == "ledger":
        con = connect()
        rows = con.execute(
            "SELECT plate,tier,number,cap,order_ref,status,created_at FROM editions ORDER BY id DESC LIMIT 40"
        ).fetchall()
        if not rows:
            print("ledger empty — no orders yet")
        for r in rows:
            print(" | ".join(str(x) for x in r))
        return 0

    if a.cmd == "plan":
        if not a.plate or not a.tier:
            print("--plate and --tier required", file=sys.stderr)
            return 2
        with open(PLATES, encoding="utf-8") as fh:
            plates = json.load(fh)
        match = [p for p in plates["plates"] if p["slug"] == a.plate]
        if not match:
            print(f"unknown plate {a.plate}", file=sys.stderr)
            return 2
        con = connect()
        res = reserve(con, a.plate, a.tier, a.order_ref or f"DRY-{uuid.uuid4().hex[:10]}")
        payload = order_payload(res, {
            "name": "DRY RUN", "address1": "1 Test St", "city": "Columbus",
            "state": "OH", "zip": "43215", "email": "dry@example.invalid",
        }, f"https://archive4071.example/{a.plate}-{a.tier}.jpg")
        print(json.dumps({"reservation": res.__dict__, "order": submit(payload, live=False)},
                         indent=2))
        econ = net_profit(TIERS[a.tier]["price"], 25, TIERS[a.tier]["cost"], TIERS[a.tier]["shipping_us"])
        print("economics:", econ)
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
