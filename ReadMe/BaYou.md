# BaYou

**Reads the road. Stays by you.**

BaYou is Tread's own detection model. It is a family of departments, the way YOLOv8 is a family of models. Say it like Houston says it: *BY-you*.

| Name | What it is |
|---|---|
| **Treadrive** (Tread) | The app |
| **Trae** | The AI assistant. The voice of Tread |
| **BaYou** | The detection model, with all its departments |

BaYou sees. Trae speaks. Neither one steers. The driver drives.

## Departments

**In the app today (Dec 29, 2026): BaYou-Light-V1, and nothing else.** It runs on the phone and finds vehicles and lane paint. People, animals and signs are not in it. YOLO is out of the app since Dec 26.

| Name | Masters | Where it stands (Dec 29, 2026) |
|---|---|---|
| **BaYou-Lx** | Lane lines, crosswalks, stop lines, arrows, painted words | v3 trained. BaYou-Light-V1 does this job in the app |
| **BaYou-Rx** | Any drivable surface and where it ends: curbs, ditches, grass and dirt edges, dirt roads, one-lane roads, roads whose paint is gone | Rules and first drafts, not trained |
| **BaYou-Cx** | Every vehicle | V3 trained and ahead of YOLO on our exam. BaYou-Light-V1 does this job in the app. From V4 on: **BaYou-Vx** |
| **BaYou-Px** | People, including cyclists | Labeled, not trained. Nobody does this job in the app |
| **BaYou-Sx** | Signs: rules, speed limits, guide signs | Labeled as "sign" only, not trained |
| **BaYou-LLx** | Traffic lights and walk signals | Labeled, not trained |
| **BaYou-?x** | Not named yet | Reserved |

Waiting for a name: work zones (cones, barriers, debris) and weather.

### Who owns what when it could be two

- **Paint you can still see is Lx. A road whose paint is gone is Rx.**
- A crosswalk on the ground is Lx. A crosswalk sign on a pole is Sx. The walk signal is LLx.
- A stop line is Lx. A stop sign is Sx.
- A curb is Rx, even when it is painted yellow or red.
- A motorcycle is Cx. The person riding it is Px.

## Naming rules

One pattern, decided by Arnaud on Dec 25, 2026: **brand, department, version.**

> **BaYou-Lx-V4**

| Department | Name | Next version |
|---|---|---|
| Lanes | BaYou-Lx | V4 |
| Vehicles | BaYou-Cx, then BaYou-Vx | V4 |
| People | BaYou-Px | V1 |
| Roads | BaYou-Rx | V1 |
| Signs | BaYou-Sx | V1 |
| Lights | BaYou-LLx | V1 |
| All of them together | BaYou | V1 |

- Capital B, capital Y, capital V, with hyphens between the parts. New department codes follow the same pattern.
- The same name everywhere: on screen, in docs, on notebooks and zips. The model file is the name plus `.onnx`: `BaYou-Lx-V4.onnx`.
- Do not add the plain word. Lx already means lanes, so never "Lx-lanes".
- Lx is lanes, LLx is lights. Check which one you typed.
- Lx v1, v2 and v3 came before this rule. They keep the names and file names they shipped with (`bayou-lx-lanes-v3.onnx`), so the app can still find them.
- Every department has its own version numbers.
- A complete "BaYou-V1" exists only when the departments ship together. It does not exist yet.
- **Never put the BaYou name on boxes that YOLO drew.** The app has none since Dec 26, 2026.
- **No BaYou department starts from YOLO** (decided by Arnaud, Dec 25, 2026). No YOLO weights, no YOLO training code, no labels drawn by YOLO. YOLO is the opponent we measure against, never the parent.

## Report card

Same 20 exam photos every time. BaYou never trains on them.

| Lx on the first exam | v1 | v2 | v3 |
|---|---|---|---|
| Trained on | 90 photos | 200 photos | 400 photos |
| **All 20** | 75.5 | 84.3 | **85.5** |
| Night (5) | 89.2 | **92.4** | 90.0 |
| Day (15) | 67.2 | 79.5 | **82.8** |
| New drives only (16) | 77.3 | 85.0 | **86.2** |
| Share of drawn lines that are real | 75.0% | 88.4% | **91.0%** |
| Crosswalk paint found (3 photos) | not taught | 16.9% | **45.8%** |

| Second exam: 20 roads from other cars | v2 | v3 |
|---|---|---|
| **All 20** | 84.3 | **88.8** |

Where v3 is weaker: night slipped a little, it sometimes marks a curb as a line, and it still misses most of a faded yellow line on cracked road.

What this does not prove: these are small exams, the answer keys are still drafts, and nothing here has been tested on a phone in a moving car.

**Rule:** a new version replaces the old one only after it beats it on the same exam. Keep the old file so we can go back.

## How BaYou learns

1. **Hard photos on purpose.** Worn paint, bare curbs, glare, night, broken roads.
2. **The ladder.** The worst roads in the West, then the dirt roads of Bambili, Cameroon, then pictures we generate that are worse than real roads.
3. **Easy roads stay in the mix**, so it does not forget them.
4. **Only real roads grade it.** Generated pictures can train, never test.
5. **Memory comes later.** Today BaYou reads each frame fresh. Later it should carry forward what it just saw. History adds to what the camera sees. It never erases it.

## The goal: own all of it

Decided by Arnaud, Dec 25, 2026:

- **Cx and Px will be built our own way, like Lx.** Cx did, and YOLO left the app on Dec 26, 2026. Px is still to come.
- **Our own photos replace the 200 screenshots.** Target: at least 1,000 new photos a week from Arnaud's own drives around Houston.
- **Labels get redone cleanly** by department as the new photos come in.

So there are two lines, and they never mix:

| Line | Trained on | Use |
|---|---|---|
| Experiment (Lx v1, v2, v3) | Screenshots and anything borrowed | Learning, testing, showing what works |
| Owned (starts with our own photos) | Only photos we own or have permission to use | The one that can be offered to others |

The owned line needs its own exam too, made from our own drives.

## Offering a department by itself

Each department has its own model, labels and report card, so any one could be leased alone or with the rest. **None is ready to lease today.** A department is ready only when every box is checked:

- [ ] We own the training photos or have written permission for this use
- [ ] The model it started from allows it
- [ ] The training code allows it
- [ ] A person reviewed the exam answer key
- [ ] It was tested on real drives by phone, with results written down
- [ ] Its limits are written in plain words, including "not for steering a car"

What stands in the way now:

| Issue | Touches | What clears it |
|---|---|---|
| The 200 photos are screenshots of other people's videos, marked "experiment only" | All departments | Retrain on photos we shot, or photos we have permission to use |
| Ultralytics says models trained or fine-tuned with its YOLO fall under AGPL-3.0: share the whole project's code, or buy its license (ultralytics.com/license) | Our first vehicle test model, which was tuned from YOLO. No longer the app | Done for the app: YOLO is out. Cx started clean, Px will too. That test model is retired and never becomes a BaYou version |
| Lx started from a ResNet-18 already trained on ImageNet photos | Lx, and any department built the same way | Get those terms checked, or train the starting point ourselves once we have enough of our own photos |

What is already ours to reuse: the names, the label rules, the exam method and the way we pick photos. A lawyer should confirm all of this before any deal.

## Credit

200 of v3's training photos and the 20 photos of the second exam come from [comma10k](https://github.com/commaai/comma10k) by comma.ai, under the MIT license. Their license notice travels with any copy of those photos.

## Files

- `data/bayou.json`: names, departments, versions, scores and file fingerprints
- `data/classes.json`: every class and its department
- `data/TRAINING_NOTES.md`: the photos, the exam and the label rules

Model files do not go in this repo. It is public.
