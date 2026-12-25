# Tread data foundation

Dictionary + database design only. No live app, detection, or Trae changes.
Do not run `schema.sql` against the live Neon database without owner review.
All API keys / connection strings stay in environment variables
(`DATABASE_URL`, `R2_*`), never in the repo.

## Sources
- FHWA MUTCD 11th Edition with Revision 1, mutcd.fhwa.dot.gov
  (official page: https://mutcd.fhwa.dot.gov/kno_11th_Editionr1.htm)

## Files
- `bayou.json` — the official list: names, departments, models, scores, exam.
- `TRAINING_NOTES.md` — the 200 training photos, the exam and the label rules.
- `classes.json` — 56 classes. Departments use BaYou codes: cx, px, lx, rx,
  sx, llx. Signs keep a `group`: rule_signs, speed_limit, guide_signs.
  work_zones and surface_weather (image tag, no classes) keep their old
  names until Arnaud names them.
  Not from MUTCD (marked in source): cars and people, all rx classes,
  road words, signal_unknown, not_a_lane, debris.
- `schema.sql` — Neon tables: drives (split assigned per drive),
  images (R2 path, hash, source, license, review status, weather,
  time_of_day, is_synthetic), labels, classes, dataset_versions,
  dataset_version_images (exact membership + split; trigger enforces
  per-drive split and no-drive images never in test), models, scores.

## Old department names to BaYou
| Old | New |
|---|---|
| road_users | cx (vehicle, motorcycle) and px (person, cyclist) |
| lanes | lx |
| (none) | rx |
| rule_signs, speed_limit, guide_signs | sx, with the old name kept as `group` |
| traffic_lights | llx |
| work_zones, surface_weather | unchanged, waiting for a name |

## Section verification (starred sections, this pass)
Checked against official FHWA 11th Edition PDFs (Parts 2B/2C/3/4/7/8).
Many first-pass numbers were 2009-edition numbering and were corrected:
- Markings: white lane line 3B.04* -> 3B.06; edge line 3B.06* -> 3B.09;
  stop/yield line 3B.16* -> 3B.19; crosswalk 3B.18* -> 3C.03;
  lane arrow 3B.20* -> 3B.23.
- Signals: steady indications 4D.04* -> 4A.03; flashing yellow arrow
  4D.05* -> 4A.04; pedestrian WALK/DON'T WALK 4E.06* -> 4A.06.
- Signs: STOP 2B.07* -> 2B.04; YIELD 2B.08* -> 2B.05;
  Speed Limit 2B.13* -> 2B.21; Lane Must Turn 2B.28 confirmed;
  Do Not Enter 2B.37* -> 2B.46; Wrong Way -> 2B.47; One Way 2B.38* -> 2B.49;
  No Parking R8-3 2B.42* -> 2B.52; School S1-1 7B.12* -> 7B.02;
  Turn/Curve 2C.06* -> 2C.07; Intersection 2C.12* -> 2C.41;
  Signal/Stop Ahead 2C.17* -> 2C.35; Merge 2C.21* -> 2C.45;
  Pedestrian Crossing 2C.50* -> 2C.55; Railroad Advance W10-1 2C.43* -> 8B.06.

## Still unverified
- Revision 1 (Dec 2025) PDFs: direct PDF links on the FHWA Rev.1 page
  could not be extracted/fetched in this pass, so numbering was verified
  against the official 11th Edition (Dec 2023) PDFs. Rev.1 renumbering
  was not re-checked section by section (one secondary source states
  Chapter 2B numbering is unchanged in Rev.1).
- Cone/barrier: Part 6 section numbers not verified (marked *).
- Guide sign: generic class, Part 2D/2E, no single section (*).
- "20 most common signs" is a judgment selection, not an FHWA ranking.
- State supplements / older signs on real roads are not covered.
