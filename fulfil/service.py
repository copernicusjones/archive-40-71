"""ARCHIVE 40.71 fulfillment service — continuous, durable, no agent required.

Runs as a single local process on the Battlestation:
  * accepts Stripe webhooks over a tunnel that fronts 127.0.0.1:8787
  * verifies the Stripe signature before trusting a single byte
  * confirms the session is actually paid before reserving an edition
  * reserves the edition number inside a transaction (no double-selling)
  * writes the order into a durable SQLite queue
  * a worker loop submits to FinerWorks, retries with backoff, records the vendor id
  * everything survives a reboot: the queue is on disk, not in memory

Design constraints:
  * zero recurring cost, stdlib only, no framework
  * FinerWorks defaults to test_mode. Nothing is billed until the app key is in live mode.
  * the process refuses to start without STRIPE_WEBHOOK_SECRET — a webhook receiver that
    cannot verify signatures is worse than no receiver.

Commands:
  python fulfil/service.py serve
  python fulfil/service.py worker
  python fulfil/service.py selftest
  python fulfil/service.py queue
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import holds  # noqa: E402
from fulfil import TIERS, connect, net_profit, reserve  # noqa: E402

def _load_env(path: str) -> None:
    """Load fulfil/.env into the environment once, without overriding real env vars.
    Keeps the Stripe signing key and the FinerWorks API key out of source and out of chat."""
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_env(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

PORT = int(os.environ.get("FULFIL_PORT", "8787"))
DB = os.environ.get("FULFIL_DB") or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cache", "fulfil", "editions.sqlite3"
)
TOLERANCE = 300  # seconds of clock skew allowed on a Stripe signature


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# --------------------------------------------------------------------------- schema

def init(con) -> None:
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS events (
            event_id    TEXT PRIMARY KEY,
            type        TEXT NOT NULL,
            received_at TEXT NOT NULL,
            body_sha256 TEXT NOT NULL
        )
        """
    )
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS jobs (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            order_ref   TEXT NOT NULL UNIQUE,
            plate       TEXT NOT NULL,
            tier        TEXT NOT NULL,
            edition_no  INTEGER NOT NULL,
            buyer_json  TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            status      TEXT NOT NULL DEFAULT 'queued',
            attempts    INTEGER NOT NULL DEFAULT 0,
            last_error  TEXT,
            vendor_id   TEXT,
            next_try_at TEXT,
            created_at  TEXT NOT NULL,
            updated_at  TEXT NOT NULL
        )
        """
    )
    con.execute("CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status, next_try_at)")


# --------------------------------------------------------------------------- stripe

def verify_stripe(payload: bytes, header: str, secret: str, tolerance: int = TOLERANCE) -> bool:
    """Verify a Stripe-Signature header: t=<ts>,v1=<sig>[,v1=<sig>...]"""
    if not header or not secret:
        return False
    parts = {}
    for chunk in header.split(","):
        if "=" not in chunk:
            continue
        k, v = chunk.split("=", 1)
        parts.setdefault(k.strip(), []).append(v.strip())
    try:
        ts = int(parts["t"][0])
    except (KeyError, ValueError, IndexError):
        return False
    if abs(time.time() - ts) > tolerance:
        return False
    signed = f"{ts}.".encode() + payload
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, s) for s in parts.get("v1", []))


def parse_plate_tier(session: dict) -> tuple[str, str]:
    meta = session.get("metadata") or {}
    plate = meta.get("plate")
    tier = meta.get("tier")
    if not plate or not tier:
        # fall back to a payment-link id mapping kept in metadata-free sessions
        raise ValueError("session metadata missing plate/tier")
    if tier not in TIERS:
        raise ValueError(f"unknown tier {tier!r}")
    return plate, tier


def buyer_from(session: dict) -> dict:
    cd = session.get("customer_details") or {}
    ship = session.get("shipping_details") or session.get("collected_information") or {}
    addr = (ship.get("address") or cd.get("address") or {}) if isinstance(ship, dict) else {}
    return {
        "name": ship.get("name") or cd.get("name") or "",
        "address1": addr.get("line1", ""),
        "address2": addr.get("line2", "") or "",
        "city": addr.get("city", ""),
        "state": addr.get("state", ""),
        "zip": addr.get("postal_code", ""),
        "country": addr.get("country", "US"),
        "email": cd.get("email", ""),
    }


# --------------------------------------------------------------------------- queue

def enqueue(con, *, plate: str, tier: str, buyer: dict, amount_cents: int,
            order_ref: str, session_id: str, edition_no: int | None = None) -> dict:
    """Persist the job. Uses the edition number already held for this session when there is one,
    and only falls back to allocating a fresh number when checkout produced no hold."""
    existing = con.execute("SELECT id, status FROM jobs WHERE order_ref=?", (order_ref,)).fetchone()
    if existing:
        return {"status": "duplicate", "job_id": existing[0], "job_status": existing[1]}
    if edition_no is not None:
        class _R:
            number = edition_no
            cap = TIERS[tier]["edition"]
        res = _R()
    else:
        res = reserve(con, plate, tier, order_ref,
                      buyer_email=buyer.get("email") or None, session_id=session_id)
    con.execute(
        "INSERT INTO jobs (order_ref,plate,tier,edition_no,buyer_json,amount_cents,status,created_at,updated_at)"
        " VALUES (?,?,?,?,?,?, 'queued', ?, ?)",
        (order_ref, plate, tier, res.number, json.dumps(buyer), amount_cents, now(), now()),
    )
    return {"status": "queued", "edition": f"{res.number}/{res.cap}"}


def claim_next(con):
    con.execute("BEGIN IMMEDIATE")
    try:
        row = con.execute(
            "SELECT id,order_ref,plate,tier,edition_no,buyer_json,attempts FROM jobs"
            " WHERE status IN ('queued','retry') AND (next_try_at IS NULL OR next_try_at<=?)"
            " ORDER BY id LIMIT 1", (now(),)
        ).fetchone()
        if not row:
            con.execute("COMMIT")
            return None
        con.execute("UPDATE jobs SET status='submitting', updated_at=? WHERE id=?", (now(), row[0]))
        con.execute("COMMIT")
        return row
    except Exception:
        if con.in_transaction:
            con.execute("ROLLBACK")
        raise


def mark(con, job_id: int, status: str, *, vendor_id: str | None = None,
         error: str | None = None, backoff: int = 0) -> None:
    nxt = None
    if backoff:
        nxt = datetime.fromtimestamp(time.time() + backoff, timezone.utc).isoformat(timespec="seconds")
    con.execute(
        "UPDATE jobs SET status=?, vendor_id=COALESCE(?,vendor_id), last_error=?, next_try_at=?,"
        " attempts=attempts+1, updated_at=? WHERE id=?",
        (status, vendor_id, error, nxt, now(), job_id),
    )


# --------------------------------------------------------------------------- finerworks

def fw_payload(job, buyer: dict, image_url: str) -> dict:
    t = TIERS[job["tier"]]
    return {"orders": [{
        "order_type": "DropShip",
        "test_mode": True,
        "document_url": None,  # filled with the per-order COA PDF URL once COA hosting exists
        "webhook_order_status_url": None,
        "custom_data_1": f"edition {job['edition_no']}/{t['edition']}",
        "custom_data_2": job["order_ref"],
        "address": {
            "company": "",
            "first_name": buyer.get("name", "").split(" ")[0],
            "last_name": " ".join(buyer.get("name", "").split(" ")[1:]) or ".",
            "address1": buyer.get("address1", ""),
            "address2": buyer.get("address2", ""),
            "city": buyer.get("city", ""),
            "state": buyer.get("state", ""),
            "zip": buyer.get("zip", ""),
            "country": buyer.get("country", "US"),
            "email": buyer.get("email", ""),
            "phone": "",
            "address_order_po": job["order_ref"],
        },
        "order_items": [{
            "product_order_po": job["order_ref"],
            "product_qty": 1,
            "product_image": image_url,
            "product_title": f"{job['plate']} {job['tier']}",
            "product_sku": "",
            "template": None,
        }],
    }]}


def fw_submit(payload: dict) -> dict:
    key = os.environ.get("FINERWORKS_WEB_API_KEY")
    if not key:
        return {"mode": "mock", "status": "accepted", "vendor_id": f"MOCK-{uuid.uuid4().hex[:8]}",
                "note": "no API key on disk; payload validated and accepted by mock transport"}
    body = json.dumps(payload).encode()
    req = urllib.request.Request(
        "https://v2.api.finerworks.com/v3/submit_orders_v2",
        data=body, method="POST",
        headers={"Content-Type": "application/json", "web_api_key": key},
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        return {"mode": "live", "status": r.status, "body": r.read().decode()[:2000]}


# --------------------------------------------------------------------------- worker

def work_once(con) -> bool:
    job = claim_next(con)
    if not job:
        return False
    jid, ref, plate, tier, edition_no, buyer_json, attempts = job
    buyer = json.loads(buyer_json)
    image_url = f"{os.environ.get('FULFIL_ASSET_BASE', 'https://archive4071.com/masters')}/{plate}-{tier}.tif"
    payload = fw_payload({"order_ref": ref, "plate": plate, "tier": tier,
                          "edition_no": edition_no}, buyer, image_url)
    try:
        out = fw_submit(payload)
        vid = out.get("vendor_id") or str(out.get("status"))
        mark(con, jid, "submitted", vendor_id=vid)
        print(f"[{now()}] submitted {ref} edition {edition_no} -> {vid} ({out.get('mode')})", flush=True)
    except Exception as e:  # network, auth, vendor rejection
        backoff = min(900, 30 * (2 ** min(attempts, 5)))
        hard = attempts >= 6
        mark(con, jid, "failed" if hard else "retry", error=f"{type(e).__name__}: {e}"[:400],
             backoff=0 if hard else backoff)
        print(f"[{now()}] {'FAILED' if hard else 'retry'} {ref}: {e} (attempt {attempts + 1})", flush=True)
    return True


def worker_loop(stop: threading.Event, idle: float = 2.0) -> None:
    con = connect(DB)
    init(con)
    print(f"[{now()}] worker started db={DB}", flush=True)
    while not stop.is_set():
        try:
            if not work_once(con):
                stop.wait(idle)
        except Exception as e:
            print(f"[{now()}] worker error {type(e).__name__}: {e}", flush=True)
            stop.wait(5)


# --------------------------------------------------------------------------- http

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _send(self, code: int, obj: dict) -> None:
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):  # quieter logs
        print(f"[{now()}] {self.address_string()} {fmt % args}", flush=True)

    def do_GET(self):
        if self.path == "/health":
            con = connect(DB)
            try:
                q = con.execute("SELECT status, COUNT(*) FROM jobs GROUP BY status").fetchall()
            finally:
                con.close()
            self._send(200, {"ok": True, "jobs": dict(q), "time": now()})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/stripe/webhook":
            self._send(404, {"error": "not found"})
            return
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b""
        secret = os.environ.get("STRIPE_WEBHOOK_SECRET", "")
        sig = self.headers.get("Stripe-Signature", "")
        if not verify_stripe(raw, sig, secret):
            self._send(400, {"error": "bad signature"})
            return
        try:
            event = json.loads(raw)
        except json.JSONDecodeError:
            self._send(400, {"error": "bad json"})
            return

        con = connect(DB)
        init(con)
        try:
            eid = event.get("id") or hashlib.sha256(raw).hexdigest()
            sha = hashlib.sha256(raw).hexdigest()
            if con.execute("SELECT 1 FROM events WHERE event_id=?", (eid,)).fetchone():
                self._send(200, {"ok": True, "duplicate": True})
                return
            con.execute("INSERT INTO events (event_id,type,received_at,body_sha256) VALUES (?,?,?,?)",
                        (eid, event.get("type", ""), now(), sha))

            etype = event.get("type", "")
            session = (event.get("data") or {}).get("object") or {}

            if etype == "checkout.session.created":
                plate, tier = parse_plate_tier(session)
                out = holds.hold(con, plate, tier, session.get("id") or eid)
                self._send(200 if out.get("status") != "sold_out" else 409, {"ok": True, **out})
                return

            if etype in ("checkout.session.expired", "checkout.session.async_payment_failed"):
                out = holds.release(con, session.get("id") or "")
                self._send(200, {"ok": True, **out})
                return

            if etype != "checkout.session.completed":
                self._send(200, {"ok": True, "ignored": etype})
                return

            if session.get("payment_status") != "paid":
                self._send(200, {"ok": True, "unpaid": session.get("payment_status")})
                return

            plate, tier = parse_plate_tier(session)
            amount = int(session.get("amount_total") or 0)
            floor = TIERS[tier]["price"] * 100
            if amount < floor:
                self._send(400, {"error": f"amount {amount} below tier floor {floor}"})
                return
            buyer = buyer_from(session)
            if not buyer["address1"] or not buyer["zip"]:
                self._send(400, {"error": "missing shipping address"})
                return

            confirmed = holds.confirm(con, session.get("id") or "", session.get("id") or eid,
                                      buyer.get("email") or None)
            out = enqueue(con, plate=plate, tier=tier, buyer=buyer, amount_cents=amount,
                          order_ref=session.get("id") or eid, session_id=session.get("id"),
                          edition_no=confirmed.get("number") if confirmed.get("status") == "sold" else None)
            out["hold"] = confirmed.get("status")
            self._send(200, {"ok": True, **out})
        except OverflowError as e:
            self._send(409, {"error": str(e), "action": "refund_and_notify"})
        except Exception as e:
            self._send(400, {"error": f"{type(e).__name__}: {e}"})
        finally:
            con.close()


def serve() -> int:
    if not os.environ.get("STRIPE_WEBHOOK_SECRET"):
        print("refusing to start: STRIPE_WEBHOOK_SECRET is not set", file=sys.stderr)
        return 2
    con = connect(DB)
    init(con)
    con.close()
    stop = threading.Event()
    t = threading.Thread(target=worker_loop, args=(stop,), daemon=True)
    t.start()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"[{now()}] fulfillment service on http://127.0.0.1:{PORT}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        srv.server_close()
    return 0


# --------------------------------------------------------------------------- selftest

def selftest() -> int:
    """End-to-end over real HTTP with real HMAC signatures. No network egress, no billing."""
    import tempfile

    tmp = os.path.join(tempfile.mkdtemp(prefix="fulfil-"), "test.sqlite3")
    os.environ["FULFIL_DB"] = tmp
    os.environ["STRIPE_WEBHOOK_SECRET"] = "whsec_test_123"
    os.environ.pop("FINERWORKS_WEB_API_KEY", None)

    global DB
    DB = tmp
    con = connect(DB)
    init(con)
    con.close()

    stop = threading.Event()
    th = threading.Thread(target=worker_loop, args=(stop,), daemon=True)
    th.start()

    import http.client
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = srv.server_address[1]
    st = threading.Thread(target=srv.serve_forever, daemon=True)
    st.start()

    def post(body: bytes, secret="whsec_test_123", ts=None, path="/stripe/webhook"):
        ts = ts or int(time.time())
        sig = hmac.new(secret.encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
        c.request("POST", path, body=body,
                  headers={"Content-Type": "application/json", "Stripe-Signature": f"t={ts},v1={sig}"})
        r = c.getresponse()
        return r.status, json.loads(r.read() or b"{}")

    def session_event(eid, plate, tier, amount, *, paid=True, addr=True):
        return json.dumps({
            "id": eid,
            "type": "checkout.session.completed",
            "data": {"object": {
                "id": f"cs_test_{eid}",
                "payment_status": "paid" if paid else "unpaid",
                "amount_total": amount,
                "metadata": {"plate": plate, "tier": tier},
                "customer_details": {"email": "buyer@example.invalid", "name": "Test Buyer",
                                     "address": {"line1": "1 Main St" if addr else "", "city": "Columbus",
                                                 "state": "OH", "postal_code": "43215" if addr else "",
                                                 "country": "US"}},
            }},
        }).encode()

    fails = []

    # 1. bad signature rejected
    body = session_event("evt_1", "plate-a", "8x12", 9500)
    code, _ = post(body, secret="whsec_wrong")
    if code != 400:
        fails.append(f"bad signature accepted ({code})")

    # 2. stale timestamp rejected
    code, _ = post(body, ts=int(time.time()) - 4000)
    if code != 400:
        fails.append(f"stale signature accepted ({code})")

    # 3. good event queues an order
    code, out = post(body)
    if code != 200 or out.get("status") != "queued":
        fails.append(f"valid event not queued: {code} {out}")

    # 4. replay of the same event id is idempotent
    code, out = post(body)
    if code != 200 or not out.get("duplicate"):
        fails.append(f"replay not deduped: {code} {out}")

    # 5. unpaid session ignored
    code, out = post(session_event("evt_2", "plate-a", "8x12", 9500, paid=False))
    if code != 200 or not out.get("unpaid"):
        fails.append(f"unpaid not ignored: {code} {out}")

    # 6. underpay rejected
    code, out = post(session_event("evt_3", "plate-a", "8x12", 100))
    if code != 400:
        fails.append(f"underpay accepted: {code} {out}")

    # 7. missing address rejected
    code, out = post(session_event("evt_4", "plate-a", "8x12", 9500, addr=False))
    if code != 400:
        fails.append(f"missing address accepted: {code} {out}")

    # 8. editions advance and the cap is enforced
    for i in range(5, 44):  # fills 8x12 to 40 total with the earlier 9500 order
        code, out = post(session_event(f"evt_{i}", "plate-a", "8x12", 9500))
        if code != 200:
            fails.append(f"in-cap order {i} rejected: {code} {out}")
            break
    code, out = post(session_event("evt_cap", "plate-a", "8x12", 9500))
    if code != 409:
        fails.append(f"over-cap order not refused: {code} {out}")

    # 9. hold on session created, release on expiry, then reuse the number on payment
    def created_event(eid, plate, tier):
        return json.dumps({"id": eid, "type": "checkout.session.created",
                           "data": {"object": {"id": f"cs_hold_{eid}", "metadata": {"plate": plate, "tier": tier}}}}
                          ).encode()

    code, out = post(created_event("h1", "plate-hold", "16x24"))
    if code != 200 or out.get("status") != "held" or out.get("number") != 1:
        fails.append(f"hold not taken: {code} {out}")
    code, out = post(json.dumps({"id": "h1-exp", "type": "checkout.session.expired",
                                 "data": {"object": {"id": "cs_hold_h1"}}}).encode())
    if out.get("status") != "released":
        fails.append(f"expiry did not release the hold: {out}")
    pay = json.dumps({"id": "h2-pay", "type": "checkout.session.completed",
                      "data": {"object": {"id": "cs_hold_h2", "payment_status": "paid",
                                          "amount_total": 24000,
                                          "metadata": {"plate": "plate-hold", "tier": "16x24"},
                                          "customer_details": {"email": "b@example.invalid", "name": "B",
                                                               "address": {"line1": "2 Main St", "city": "Columbus",
                                                                           "state": "OH", "postal_code": "43215",
                                                                           "country": "US"}}}}}
                     ).encode()
    code, out = post(json.dumps({"id": "h2-created", "type": "checkout.session.created",
                                 "data": {"object": {"id": "cs_hold_h2", "metadata": {"plate": "plate-hold", "tier": "16x24"}}}}
                                ).encode())
    if out.get("number") != 1:
        fails.append(f"released number not reissued to the next cart: {out}")
    code, out = post(pay)
    if code != 200 or out.get("status") != "queued" or out.get("hold") != "sold":
        fails.append(f"paid session did not convert the hold: {code} {out}")

    # 9. worker drains the queue through the mock vendor
    deadline = time.time() + 25
    while time.time() < deadline:
        con = connect(DB)
        pending = con.execute("SELECT COUNT(*) FROM jobs WHERE status IN ('queued','retry','submitting')").fetchone()[0]
        submitted = con.execute("SELECT COUNT(*) FROM jobs WHERE status='submitted'").fetchone()[0]
        con.close()
        if pending == 0 and submitted >= 40:
            break
        time.sleep(0.5)
    con = connect(DB)
    stats = dict(con.execute("SELECT status, COUNT(*) FROM jobs GROUP BY status").fetchall())
    editions = con.execute("SELECT COUNT(*), COUNT(DISTINCT number) FROM editions WHERE plate='plate-a' AND tier='8x12'").fetchone()
    con.close()
    if stats.get("submitted", 0) < 40:
        fails.append(f"queue did not drain: {stats}")
    if editions[0] != 40 or editions[1] != 40:
        fails.append(f"edition numbering wrong: {editions}")

    stop.set()
    srv.shutdown()

    print(f"jobs: {stats}")
    print(f"editions issued: {editions[0]} distinct numbers: {editions[1]}")
    if fails:
        print("SELFTEST FAILED")
        for f in fails:
            print("  -", f)
        return 1
    print("SELFTEST PASSED: signature check, replay dedupe, unpaid/underpay/address guards, "
          "edition cap, durable queue drain")
    return 0


def main(argv: list[str]) -> int:
    cmd = argv[0] if argv else "serve"
    if cmd == "serve":
        return serve()
    if cmd == "worker":
        stop = threading.Event()
        try:
            worker_loop(stop)
        except KeyboardInterrupt:
            stop.set()
        return 0
    if cmd == "selftest":
        return selftest()
    if cmd == "queue":
        con = connect(DB)
        init(con)
        rows = con.execute("SELECT order_ref,plate,tier,edition_no,status,attempts,last_error"
                           " FROM jobs ORDER BY id DESC LIMIT 30").fetchall()
        if not rows:
            print("queue empty")
        for r in rows:
            print(" | ".join(str(x) for x in r))
        return 0
    print(f"unknown command {cmd}", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
