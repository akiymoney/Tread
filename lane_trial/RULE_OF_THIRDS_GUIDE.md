# Tread's Rule-of-Thirds Guide

Official definition, in normalized video-frame coordinates (3x3 grid,
origin top-left):

- Base left: (1/3, 1)
- Base right: (2/3, 1)
- Tip: (1/2, 1/2)

It is a triangle. For y from 0.5 to 1: x = 0.5 ± (y − 0.5)/3.
Same definition for any resolution and for portrait or landscape.
No pixel constants.

Defined once as `RULE_OF_THIRDS_GUIDE` in `run_lane_trial.py` and used
wherever the guide is drawn in the lane comparison.

It is a visual reference only. It must never filter, hide, move or
score a detection or lane point, and it does not widen to match any
particular camera framing.
