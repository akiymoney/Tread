"""The few emails Treadrive writes, through Cloudflare. Always about something the reader just did or is waiting for, never advertising.

Two settings turn it on, only ever in the server's settings: EMAIL_KEY (a key that can only send) and EMAIL_ACCOUNT. Without them nothing is sent and
nothing breaks. An email that fails never stops what it was about; the log says that one failed, never to whom.
"""
import html
import json
import os
import threading
import urllib.error
import urllib.request

API = "https://api.cloudflare.com/client/v4/accounts/%s/email/sending/send"
FROM, OWNER = {"address": "hello@treadrive.com", "name": "Treadrive"}, "info@treadrive.com"
HOME = "https://www.treadrive.com/"


def on():
    return bool(os.environ.get("EMAIL_KEY") and os.environ.get("EMAIL_ACCOUNT"))


def letter(head, lines, button=None):
    """The same words twice: plain, and dressed. Everything a stranger typed is only ever text."""
    e = html.escape
    plain = "\n\n".join([head, *lines] + (["%s: %s" % button] if button else []) + ["Treadrive"])
    p = "".join('<p style="margin:13px 0 0;font-size:17px;line-height:1.6;color:#a9bfd1">%s</p>' % e(x) for x in lines)
    b = '<a href="%s" style="display:inline-block;margin-top:34px;padding:13px 34px;border-radius:34px;background:#94d7c3;color:#06101b;font-size:17px;font-weight:700;text-decoration:none">%s</a>' % (e(button[1]), e(button[0])) if button else ""
    return plain, ('<!doctype html><html lang="en"><body style="margin:0;background:#0a1726"><div style="max-width:610px;margin:auto;padding:34px 21px;background:#0a1726;color:#e8f3fb;font-family:Inter,-apple-system,Segoe UI,Roboto,sans-serif">'
                   '<div style="color:#94d7c3;font-weight:600">Treadrive</div><h1 style="margin:34px 0 0;font-size:34px;line-height:1.1;color:#e8f3fb">%s</h1>%s%s</div></body></html>' % (e(head), p, b))


def _post(to, subject, plain, dressed):
    body = json.dumps({"to": to, "from": FROM, "reply_to": OWNER, "subject": subject, "text": plain, "html": dressed}).encode()
    q = urllib.request.Request(API % os.environ.get("EMAIL_ACCOUNT", "").strip(), body, {"Authorization": "Bearer " + os.environ.get("EMAIL_KEY", "").strip(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(q, timeout=21):
            pass
    except urllib.error.HTTPError as e:
        print("[mail] not sent: %s" % e.code)
    except OSError as e:
        print("[mail] not sent: %s" % type(e).__name__)


def send(to, subject, head, lines, button=None):
    """Off it goes, and nobody waits for it."""
    if on():
        threading.Thread(target=_post, args=(to, " ".join(subject.split())[:144], *letter(head, lines, button)), daemon=True).start()


def waiting(name, price):
    send(OWNER, name + " is waiting", name + " is waiting.", ["Paid: $%d." % price if price else "Not paid."], ("Open the waiting line", HOME + "admin/waiting"))


def got(to, price):
    send(to, "We have your campaign", "We have it.", ["You paid $%d. We look at it now, and write to you the moment it is live. Your days start then, not before." % price], ("See your campaign", HOME + "campaigns"))


def live(to, until):
    send(to, "Your campaign is live", "You are on the road.", ["Your card is live on Treadrive until %s. On your page you see how often it was seen and tapped." % until], ("See your campaign", HOME + "campaigns"))


def change(to, said):
    send(to, "One change, then it can go live", "One change, then it can go live.", [said], ("Change it", HOME + "campaigns"))


def no(to, said, price):
    send(to, "We can’t run this campaign", "We can’t run this one.", [x for x in (said, "Your $%d is on its way back to you. That can take 5 to 10 days." % price if price else "") if x], ("Your page", HOME + "campaigns"))


def link(to, token, minutes):
    send(to, "Your link to Treadrive", "Here is your way in.", ["This link works once, for %d minutes. If you did not ask for it, do nothing: nobody gets in without it." % minutes], ("Open my page", HOME + "campaigns#in=" + token))
