# Treadrive+: on hold

Paused on Dec 29, 2026, so that campaigns get finished and proven first. Nothing here is lost, and nothing is half built in the app.

## Live now

`/plus` says "Coming soon" with the two prices and an "I want this" button. Nobody can buy anything. The taps are counted without a name and stand on `/admin/results`.

## Decided

- **What it is:** Treadrive without a single ad. No card, no logos of sponsors. Everything else is the same with or without it.
- **Price:** $1.99 a month or $12.99 a year.
- **No account form.** Pay with Stripe, unlock the phone once, the ads are gone.
- **A new phone:** unlock it the same way, or a link to the email used for paying.
- **Top left** says Treadrive+ on its pages. The headline of the unlock screen is "Now just unlock with your phone."
- **Three screens are drawn:** the offer, "unlock once", and "it is on".

## Already built for campaigns and ready to be used again

- The phone as the key, and the lost-phone link: `accounts.py`
- Stripe's page, refunds and asking Stripe instead of a webhook: `pay.py`
- Emails: `mail.py`

## Still to do

1. A subscription instead of a one-time payment, with an easy way to end it
2. Remember on the phone that Plus is on, and ask the server now and then whether it still is
3. Keep the card and the shop logos off for those phones
4. The three screens, and `/plus` without "Coming soon"
5. A full cycle test like the one for campaigns

## Still open

- What happens on the map when a subscription ends: the ads simply come back, or a word first
- Whether later BaYou versions belong to Plus

## Start again when

Campaigns have run once for real, from a sponsor's payment to a driver's tap, and the count of "I want this" says that people do.
