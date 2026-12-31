"""Paying for a campaign, on Stripe's own page. A card number never touches this server.

One setting turns it on: STRIPE_KEY, only ever in the server's settings. Without it campaigns go to the waiting line unpaid, as before.
Nothing has to call us back: whenever a sponsor or the owner opens their page we ask Stripe what became of the open bills.
"""
import json
import os
import urllib.error
import urllib.parse
import urllib.request

from sponsors import No

API, VERSION = "https://api.stripe.com/v1/", "2026-12-16.endive"
HOME = "https://www.treadrive.com/campaigns"
AWAY = "The payment page did not answer. Try again"


def on():
    return bool(os.environ.get("STRIPE_KEY"))


class Refused(Exception):
    """Stripe understood and said no. code = its own word for why."""
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def _call(path, data=None, once=""):
    head = {"Authorization": "Bearer " + os.environ.get("STRIPE_KEY", "").strip(), "Stripe-Version": VERSION}
    if once:                                                               # the same wish twice is done once
        head["Idempotency-Key"] = once
    q = urllib.request.Request(API + path, None if data is None else urllib.parse.urlencode(data).encode(), head)
    try:
        with urllib.request.urlopen(q, timeout=13) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            code = str(json.load(e)["error"].get("code") or e.code)
        except (ValueError, KeyError, TypeError, AttributeError):
            code = str(e.code)
        if e.code in (401, 403) or e.code >= 429:
            print("[pay] stripe: %s" % e.code)                              # the key, or their side. Never the key itself, never who
            raise No(503, AWAY)
        raise Refused(code)
    except (OSError, ValueError) as e:
        print("[pay] stripe: %s" % type(e).__name__)
        raise No(503, AWAY)


NAMES = {"pin": "sticker", "map": "map card", "trip": "trip card", "both": "map card and trip card"}


def begin(cid, name, mail, months, price, kind):
    """A bill for one campaign -> (its id, the page to pay it)."""
    long = {1: "1 month", 3: "3 months", 12: "1 year"}[months]
    s = _call("checkout/sessions", {
        "mode": "payment", "success_url": HOME + "?paid", "cancel_url": HOME, "client_reference_id": cid, "customer_email": mail,
        "line_items[0][quantity]": 1, "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": price * 100,
        "line_items[0][price_data][product_data][name]": "Treadrive " + NAMES[kind] + ", " + long,
        "line_items[0][price_data][product_data][description]": "For %s. Your days start when it goes live." % name,
        "allowed_payment_method_types[0]": "card", "allowed_payment_method_types[1]": "link",      # paid means paid, at once
        "metadata[campaign]": cid, "metadata[months]": months, "metadata[kind]": kind, "payment_intent_data[metadata][campaign]": cid, "payment_intent_data[receipt_email]": mail})
    return s["id"], s["url"]


def look(bill):
    """What became of a bill: ("paid", {...}), ("open", None) or ("gone", None)."""
    try:
        s = _call("checkout/sessions/" + urllib.parse.quote(bill, safe=""))
    except Refused:
        return "gone", None
    if s.get("payment_status") == "paid":
        m = s.get("metadata") or {}
        return "paid", {"campaign": m.get("campaign"), "kind": m.get("kind") or "trip", "months": int(m.get("months") or 0), "cents": s.get("amount_total"), "intent": s.get("payment_intent") or ""}
    return ("open" if s.get("status") == "open" else "gone"), None


def close(bill):
    """Nobody can pay this one any more. False: somebody just did, or it was over anyway."""
    try:
        _call("checkout/sessions/" + urllib.parse.quote(bill, safe="") + "/expire", {})
        return True
    except Refused:
        return False


def back(intent, cid):
    """All of it goes back. Asking twice gives it back once."""
    try:
        _call("refunds", {"payment_intent": intent, "metadata[campaign]": cid}, once="back-" + cid)
    except Refused as e:
        if e.code != "charge_already_refunded":                            # done by hand in Stripe
            print("[pay] refund: %s" % e.code)
            raise No(503, "The refund did not go through. Try again")
