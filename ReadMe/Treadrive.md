# Treadrive: where it stands

Updated Dec 30, 2026. **Start here.** Everything else in this folder goes deeper into one part.

Treadrive is a free map and trip companion for people who drive, at [treadrive.com](https://www.treadrive.com). It runs in the browser and can be put on the home screen like any app. Trae talks, BaYou sees the road, and local businesses pay for it with one tasteful card.

## Names

| Name | What it is |
|---|---|
| **Treadrive** | The product and the website. "Tread" is its short name, and still the name in this repo |
| **Trae** | The voice and the helper |
| **BaYou** | Our own road detection. Today BaYou-Light-V1, on the phone |
| **Treadrive+** | Treadrive without ads. On hold, see [Plus.md](Plus.md) |
| **aakiymoLabs** | The company |

## House rules

1. **The code does the work.** Whatever others do, we make people do less for it.
2. **Less is more.** Urgency, not manual labor. No tutorials: a button that explains itself.
3. **Sizes are Fibonacci numbers:** 3 5 8 13 21 34 55 89 144. `test_fibonacci.js` holds us to it.
4. **Never invent.** Trae says what a source or a camera really said, never that a road is safe, never "soon".
5. **Trae speaks when it changes the drive.** Danger always. Anything else: at most 3 times a trip.
6. **An ad is always marked, and always leaves again.** The card comes up all along a trip, 24 seconds at a time, with a pause the owner sets. Always marked Ad, never in Trae's voice, never over the camera. A shop's logo on the map stays, like a sign at the road.
7. **Private stays on the phone.** Saved places and driven roads never leave it. Places are used to answer and not kept.
8. **One step at a time.** One idea, one pull request, tests green, the owner merges.

## Live today

| Part | What it does | Where |
|---|---|---|
| Map and routes | Directions, search, places nearby; car, bike and foot. One button turns through three looks: behind the car, from above, the whole trip. Once you are there, the trip ends by itself | `maps.js`, `mapui.js`, `directions.py` |
| Trae | Talks along the way, answers typed or spoken wishes | `trae.js`, `ask.py`, `chatter.py`, `ear.js` |
| Trae's book | Weather, storms, floods, airports, low sun | `know.js`, `know.py`, `feeds/` |
| Drivers help drivers | Slow roads and reports, only after a yes. Police reports in the USA only | `drivers.py`, `reports.py` |
| Road memory | Your usual times and roads, on your phone only | `memory.js` |
| Stickers | Parks, monuments, World Heritage, water, camping, rest stops | `stickers.js`, `heritage.py`, `rests.py` |
| Which lane | The painted lanes before exits and turns, ours lit; he says it in time. From OpenStreetMap, collected once a month on GitHub, kept on Cloudflare (Worker and bucket `treadrive-lanes`) | `turnlanes.py`, `turnlanes.js`, `lanebook.py`, `worker/lanes.js` |
| Speed sign | The posted limit above the places button; faster than that, the driver's own speed in red. From Geoapify with the route, only where it is not assumed. Without a limit, just the speed | `directions.py`, `speed.js` |
| Road view | Lane lines and vehicles through the camera, recording with one tap | `light.js`, `corridor.js` |
| Sponsors | Accounts, campaigns, waiting line, card, map logo, results | [Campaigns.md](Campaigns.md) |

## Settings

They live only in Render. Never in this repo: it is public.

| Setting | Turns on |
|---|---|
| `TREAD_PASSWORD`, `TREAD_SECRET` | The owner's pages, and every login |
| `DATABASE_URL` | Sponsors, accounts, campaigns, counts. Its own project at Neon, named Treadrive |
| `GEOAPIFY_KEY` | Directions, search, places nearby |
| `TOMTOM_KEY` | Live traffic and closed roads, on the open map and before a trip. During a trip only for the owner: TomTom's terms leave navigation out. On or off on /admin |
| `OPENAI_API_KEY` | Trae's understanding and small talk (gpt-6-luna) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Trae's own voice |
| `STILLS_...` | Teaching pictures from drivers who said yes |
| `NPS_API_KEY` | National park news |
| `STRIPE_KEY` | Paying for a campaign |
| `EMAIL_KEY`, `EMAIL_ACCOUNT` | Emails, and the link for somebody who lost a phone |

Without a setting its part is quiet and the rest works.

## What comes next

1. Switch on paying and emails, then one real campaign from start to end
2. Promote Treadrive, starting with Instagram
3. Then Treadrive+

Later: Amber alerts and news, national park cameras, a second voice, road signs seen by the camera.

## The other documents

- [Campaigns.md](Campaigns.md): the sponsor pipeline, step by step
- [Plus.md](Plus.md): Treadrive+, decided and on hold
- [BaYou.md](BaYou.md): the model, its departments and its report card
- [ReadMeFirst](ReadMeFirst): the north star for understanding the road
- [ReadMeToo](ReadMeToo): the north star for data and models
