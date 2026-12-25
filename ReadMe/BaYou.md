# BaYou

**Reads the road. Stays by you.**

BaYou is Tread's own detection model. It is a family of departments, the way YOLOv8 is a family of models. Say it like Houston says it: *BY-you*.

| Name | What it is |
|---|---|
| **Tread** | The app |
| **Trae** | The AI assistant. The voice of Tread |
| **BaYou** | The detection model, with all its departments |

BaYou sees. Trae speaks. Neither one steers. The driver drives.

## Departments

| Name | Masters | Where it stands (Dec 25, 2026) |
|---|---|---|
| **BaYou Lx** | Lane lines, crosswalks, stop lines, arrows, painted words | v2 trained, not live yet |
| **BaYou Rx** | Any drivable surface and where it ends: curbs, ditches, grass and dirt edges, dirt roads, one-lane roads, roads whose paint is gone | Rules and first drafts, not trained |
| **BaYou Cx** | Every vehicle | YOLOv8n does this job in the app |
| **BaYou Px** | People, including cyclists | YOLOv8n does this job in the app |
| **BaYou Sx** | Signs: rules, speed limits, guide signs | Labeled as "sign" only, not trained |
| **BaYou LLx** | Traffic lights and walk signals | Labeled, not trained |
| **BaYou ?x** | Not named yet | Reserved |

Waiting for a name: work zones (cones, barriers, debris) and weather.

### Who owns what when it could be two

- **Paint you can still see is Lx. A road whose paint is gone is Rx.**
- A crosswalk on the ground is Lx. A crosswalk sign on a pole is Sx. The walk signal is LLx.
- A stop line is Lx. A stop sign is Sx.
- A curb is Rx, even when it is painted yellow or red.
- A motorcycle is Cx. The person riding it is Px.

## Naming rules

- On screen and in docs: `BaYou Lx v2`. Capital B, capital Y.
- In file names, spell the word too: `bayou-lx-lanes-v2.onnx`, `bayou-llx-lights-v1.onnx`. Lx and LLx are easy to mix up.
- Every department has its own version numbers.
- A complete "BaYou v1" exists only when the departments ship together. It does not exist yet.
- **Never put the BaYou name on boxes that YOLO drew.** Until our own Cx or Px takes over, those boxes are YOLO's.
- **No BaYou department starts from YOLO** (decided by Arnaud, Dec 25, 2026). No YOLO weights, no YOLO training code, no labels drawn by YOLO. YOLO is the opponent we measure against, never the parent.

## Report card

Same 20 exam photos every time. BaYou never trains on them.

| BaYou Lx | v1 | v2 |
|---|---|---|
| Trained on | 90 photos | 200 photos |
| **All 20** | 75.5 | **84.3** |
| Night (5) | 89.2 | 92.4 |
| Day (15) | 67.2 | 79.5 |
| New drives only (16) | 77.3 | 85.0 |
| Share of drawn lines that are real | 75.0% | 88.4% |
| Crosswalks found | not taught | 16.9% |

What this does not prove: 20 photos is a small exam, the answer key is still a draft, and nothing here has been tested on a phone in a moving car.

**Rule:** a new version replaces the old one only after it beats it on the same exam. Keep the old file so we can go back.

## How BaYou learns

1. **Hard photos on purpose.** Worn paint, bare curbs, glare, night, broken roads.
2. **The ladder.** The worst roads in the West, then the dirt roads of Bambili, Cameroon, then pictures we generate that are worse than real roads.
3. **Easy roads stay in the mix**, so it does not forget them.
4. **Only real roads grade it.** Generated pictures can train, never test.
5. **Memory comes later.** Today BaYou reads each frame fresh. Later it should carry forward what it just saw. History adds to what the camera sees. It never erases it.

## The goal: own all of it

Decided by Arnaud, Dec 25, 2026:

- **Cx and Px will be built our own way, like Lx.** YOLOv8n only holds the job in the app until they win it.
- **Our own photos replace the 200 screenshots.** Target: at least 1,000 new photos a week from Arnaud's own drives around Houston.
- **Labels get redone cleanly** by department as the new photos come in.

So there are two lines, and they never mix:

| Line | Trained on | Use |
|---|---|---|
| Experiment (Lx v1, Lx v2) | Screenshots and anything borrowed | Learning, testing, showing what works |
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
| Ultralytics says models trained or fine-tuned with its YOLO fall under AGPL-3.0: share the whole project's code, or buy its license (ultralytics.com/license) | The app, while YOLOv8n still draws boxes. Our first vehicle test model, which was tuned from YOLO | Decided: Cx and Px start clean, never from YOLO. That test model is retired and never becomes a BaYou version |
| Lx started from a ResNet-18 already trained on ImageNet photos | Lx, and any department built the same way | Get those terms checked, or train the starting point ourselves once we have enough of our own photos |

What is already ours to reuse: the names, the label rules, the exam method and the way we pick photos. A lawyer should confirm all of this before any deal.

## Files

- `data/bayou.json`: names, departments, versions, scores and file fingerprints
- `data/classes.json`: every class and its department
- `data/TRAINING_NOTES.md`: the photos, the exam and the label rules

Model files do not go in this repo. It is public.
