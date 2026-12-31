# Campaigns: from "Create account" to a driver at the door

Updated Dec 31, 2026.

## The idea

One card, up to **3 free pictures**, in a new random order every time. No templates, no rules about colors or words. Pictures speak louder, and the randomness never gets old. Each picture has its own tap: **Route**, **Call** or **Website**.

**Two buckets**, on `/admin/sponsors`: **Trip card ads** come with the trip card, **Map ads** come on the open map while there is no trip. Same rhythm: 5 seconds, 24 up, a pause. **No card while driving:** it goes the moment the car rolls and stays away until the car has stood for 144 seconds. The sticker stays. Each bucket has its own sponsors and its own pause. A campaign bought on `/campaigns` goes live in the place it was bought for. **Both** is in the two at once. **Sticker** is only the logo on the map.

| | Where | 1 month | 3 months | 1 year |
|---|---|---|---|---|
| **Sticker** | The logo on the map, where the shop is | $13 | $34 | $89 |
| **Map card** | The open map, while nobody is on a trip | $21 | $55 | $144 |
| **Trip card** | When a trip begins, before the car rolls | $34 | $89 | $233 |
| **Both cards** | Both | $55 | $144 | $377 |

The sticker is free with every card. Around the shop or everywhere costs the same. Both cards always cost what the two cost. The prices live in `PLANS` in `waiting.py`, and once more on the page: a test compares them.

**Founding prices.** The page promises: who keeps running without a break keeps the price when ours go up. Nothing in the code does that yet, because nothing went up yet. Before a price changes: whoever has a campaign that is live, or ended the day before the next one starts, pays the old price.

**What is counted**, per campaign and day, never by whom: card seen (5 seconds on the screen), on a trip or on the map, card tapped, sticker in sight (5 seconds, once per visit), sticker tapped, way asked for. People are not counted: we never know who it was.

## The way

| | Who | What happens | State |
|---|---|---|---|
| 1 | Sponsor | `/campaigns`: business name, email, unlocks the phone. No password exists | |
| 2 | Sponsor | Picks the place. Pictures and taps (not for a sticker), where, how long, logo for the map | |
| 3 | Sponsor | Pays on Stripe's page | `pay` |
| 4 | Owner | Gets an email. `/admin/waiting`, oldest first | `sent` |
| 5 | Owner | **Go live**, or **Ask for a change**, or **Turn it down** | `live`, `change`, `no` |
| 6 | Driver | The card, on the next trip. The logo stays on the map | |
| 7 | Sponsor | Seen, taps, on their way. Their days started at Go live | |
| 8 | | The last day passes and the card ends by itself. **Run it again** starts a new one | over |

## Promises, and where they are kept

- **Nobody sees a picture before the owner did.** It lives in `sponsor_campaigns` and reaches the phones' list only at Go live. `waiting.py`
- **The owner approves exactly what he looked at.** If the sponsor changed it meanwhile, Go live refuses and shows the new one.
- **Paid once, for the right price.** The price is the server's, never the page's. An older bill is closed before a new one opens. `pay.py`
- **What is not run is paid back.** Turned down, taken back or account deleted before it was live: all of it. If Stripe does not answer, nothing changes and it can be tapped again.
- **What is paid for stays.** A change never costs again and never shortens the time.
- **We count totals only.** Never who, never where. `sponsors.py`

## Getting in

- The phone's lock is the key (a passkey). On a computer the browser shows a QR code and the phone answers.
- **Lost phone:** Trouble signing in? sends a link that works once, for 13 minutes. "Did you lose your phone?" removes the old key and ends every login.
- **Lost phone and email:** the owner gives a new email under Waiting line, Accounts. First make sure who is asking.

## Switching it on

Until `STRIPE_KEY` is set, campaigns arrive unpaid and can still go live. Until `EMAIL_KEY` and `EMAIL_ACCOUNT` are set, no email is sent and the lost-phone link is off.

1. Stripe: a key that may write Checkout Sessions, PaymentIntents, Charges and Refunds. As `STRIPE_KEY` in Render. There is no webhook on purpose: the server asks Stripe whenever a page is opened.
2. Cloudflare: treadrive.com under Email Sending, and a key with Email Sending: Edit. As `EMAIL_KEY`, with the account number as `EMAIL_ACCOUNT`. Emails to sponsors need the paid Workers plan.

## How it is tested

`cycle/cycle.js` plays the whole way with three phones at once: a sponsor, the owner and a driver. Real server, real database, real browser. It walks away from paying, pays, changes, goes live, taps the card on the driver's map, lets the last day pass, takes Stripe down, gets money back and loses a phone. Stripe, the email sender and the address search are stand-ins (`cycle/run.py`).

It runs on GitHub for every pull request, as **full cycle**.

**Not proven by it:** a real fingerprint or face, a real QR scan, a real card, a real email in a real inbox, and a driver on a real road. Write the date here when each has worked once:

| Real thing | Worked on |
|---|---|
| Account with a real phone | |
| Login on a computer with the QR code | |
| Payment and refund | |
| Email arrived | |
| Card tapped on a real trip | |

## Files

`campaigns.html` the sponsor's page · `accounts.py` who they are · `waiting.py` the line · `pay.py` money · `mail.py` emails · `sponsors.py` what phones read · `sponsor.js` the card · `pins.js` the logo · `banners/waiting.html` the owner's line · `banners/fit.js` every picture into shape
