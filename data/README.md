# Tread data foundation

Dictionary + database design only. No live app, detection, or Trae changes.
Do not run `schema.sql` against the live Neon database without owner review.
All API keys / connection strings stay in environment variables
(`DATABASE_URL`, `R2_*`), never in the repo.

## Sources
- FHWA MUTCD 11th Edition with Revision 1, mutcd.fhwa.dot.gov
  (Part 3 Markings PDF: https://mutcd.fhwa.dot.gov/pdfs/11th_Edition/part3.pdf)
- Verified in this pass: Part 3 structure — 3A.03 Colors (yellow = opposite
  directions / left edge of divided or one-way; white = same-direction),
  3A.04 line functions (double/solid/broken/dotted), 3B.01 Yellow Center
  Line; sign codes R1-1, R1-2, R2-1, R3-1/2/4, W1-1, W1-2, W2-1, W10-1.

## Files
- `classes.json` — 44 classes: 12 markings, 8 signals, 20 signs, 4 road
  users (road users marked not MUTCD). Fields: id, name,
  mutcd_code_or_section, color, shape, meaning, label_type (box|line),
  department, source.
- `schema.sql` — Neon tables: drives, images (R2 path, file hash, source,
  license, review status, train/val/test split), labels, classes,
  dataset_versions, models, scores. Images/files live in R2, never video
  in Postgres.

## Unverified (confirm before relying)
- Section numbers marked `*` in classes.json (3B.04+, 4D/4E, 2B/2C/7B
  sign sections) were not checked line-by-line against the Rev. 1 PDFs
  in this pass; sign codes themselves are standard and search-verified.
- "20 most common signs" is a judgment selection, not an FHWA ranking.
- Signal section numbers (Part 4) and school-sign section (Part 7)
  need confirmation.
- State supplements / older signs on real roads are not covered.
