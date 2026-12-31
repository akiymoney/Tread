"""The whole of Tread on this machine, with stand-ins for the companies outside: Stripe, the email sender and the address search.

Only for the full cycle test (cycle.js). Nothing here is part of the live site, and nothing in the live site can switch it on: the names below are
changed from the outside, in this process alone. It wants a database it may fill (DATABASE_URL), never the real one.
"""
import datetime
import json
import os
import sys
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
where = os.environ.get("DATABASE_URL", "")
if not any(x in where for x in ("localhost", "127.0.0.1", "host=/tmp")):
    sys.exit("DATABASE_URL must be a database on this machine")
PORT, SIDE = 8313, 8314
OUT = "http://127.0.0.1:%d/" % SIDE
os.environ.update(TREAD_PASSWORD="only-for-the-test", TREAD_SECRET="only-for-the-test-too", STRIPE_KEY="stand-in", EMAIL_KEY="stand-in", EMAIL_ACCOUNT="stand-in", GEOAPIFY_KEY="stand-in")

import accounts
import directions
import mail
import main
import pay
import sponsors

accounts.RP, accounts.ORIGINS = "localhost", ("http://localhost:%d" % PORT,)
accounts.HOUR = dict.fromkeys(accounts.HOUR, 999)
pay.API, mail.API, directions.BASE = OUT + "stripe/", OUT + "mail/%s", OUT + "geo/"
bills, back, letters, down = {}, {}, [], [False]


def step(kind, i, j, street=""):
    return {"from_index": i, "to_index": j, "distance": 900, "time": 90, "instruction": {"type": kind, "text": "", "streets": [street] if street else []}}


def road(q):
    (a, b), (c, d) = [[float(x) for x in p.split(",")][::-1] for p in q["waypoints"].replace("lonlat:", "").split("|")[::len(q["waypoints"].split("|")) - 1]]
    line = [[a, b], [c, b], [c, d]]
    return {"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": {"type": "MultiLineString", "coordinates": [line]}, "properties": {"distance": 9000, "time": 700, "legs": [
        {"distance": 9000, "time": 700, "steps": [step("StartAt", 0, 1, "Main Street"), step("Left", 1, 2, "Travis Street"), step("DestinationReached", 2, 2)]}]}}]}


class Outside(BaseHTTPRequestHandler):
    def say(self, d, code=200):
        b = json.dumps(d).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def log_message(self, *a):
        pass

    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode()
        u = urllib.parse.urlsplit(self.path)
        p, q = u.path.strip("/").split("/"), dict(urllib.parse.parse_qsl(u.query))
        if p[0] == "geo":
            return self.say(road(q) if "routing" in p else {"results": [{"lat": 29.7604, "lon": -95.3698, "name": "Corner Coffee", "housenumber": "1200", "street": "Main Street", "city": "Houston", "state": "Texas", "country": "United States"}]})
        if p[0] == "mail":
            letters.append(json.loads(raw))
            return self.say({"success": True})
        if p[0] == "stripe":
            return self.stripe(p[1:], dict(urllib.parse.parse_qsl(raw)))
        return self.test(p[1], q)

    do_GET = do_POST

    def stripe(self, p, d):
        if down[0]:
            return self.say({"error": {}}, 500)
        no = lambda code: self.say({"error": {"code": code}}, 400)
        if p == ["checkout", "sessions"]:
            n = "cs_%d" % (len(bills) + 1)
            bills[n] = {"id": n, "url": "https://checkout.stripe.com/c/pay/" + n, "status": "open", "payment_status": "unpaid", "amount_total": int(d["line_items[0][price_data][unit_amount]"]),
                        "metadata": {"campaign": d["metadata[campaign]"], "months": d["metadata[months]"], "kind": d["metadata[kind]"]}, "payment_intent": None}
            return self.say(bills[n])
        if p == ["refunds"]:
            k, once = d["payment_intent"], self.headers.get("Idempotency-Key")
            return self.say({}) if back.setdefault(k, once) == once else no("charge_already_refunded")
        bill = bills.get(p[2])
        if not bill:
            return no("resource_missing")
        if p[-1] == "expire":
            if bill["status"] != "open":
                return no("not_open")
            bill["status"] = "expired"
        return self.say(bill)

    def test(self, what, q):
        """What only the test may do: pay a bill, let a campaign's last day pass, take Stripe down, and look behind the curtain."""
        if what == "pay" and bills[q["bill"]]["status"] == "open":
            bills[q["bill"]].update(status="complete", payment_status="paid", payment_intent="pi_" + q["bill"])
        if what == "down":
            down[0] = q["is"] == "yes"
        if what == "over":
            with sponsors._open() as c:
                c.execute("UPDATE sponsors SET until=%s WHERE id=%s", ((datetime.date.today() - datetime.timedelta(days=3)).isoformat(), q["id"]))
            sponsors.rows(True)
        self.say({"bills": bills, "back": back, "letters": letters})


if __name__ == "__main__":
    import uvicorn
    threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", SIDE), Outside).serve_forever, daemon=True).start()
    uvicorn.run(main.app, host="127.0.0.1", port=PORT)
