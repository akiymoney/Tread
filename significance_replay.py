"""Replay sidecar recordings through the significance engine (offline).

Usage: python3 significance_replay.py sidecar.json [sidecar2.json ...]
Prints every narration event with its measurements and reason, plus the
most prominent objects that did NOT trigger, for tuning inspection.
"""
import json
import sys

from significance import evaluate


def main(paths):
    for path in paths:
        with open(path) as f:
            data = json.load(f)
        frames = data.get("frames") or []
        decisions = evaluate(frames)
        ev = [d for d in decisions if d["narration_event"]]
        print(f"\n== {path}: {len(frames)} frames, {len(decisions)} observations, "
              f"{len(ev)} narration events")
        for d in ev:
            print(f"  f{d['frame_index']} seq={d['seq']} {d['object_id']} {d['class']} "
                  f"zone={d['zone']} tier={d.get('tier')} count={d.get('count')} "
                  f"area={d['area_percent']}% growth={d['growth_ratio']} "
                  f"persist={d['persistence_frames']} reason={d['reason']}")
        triggered = {d["object_id"] for d in ev}
        missed = {}
        for d in decisions:
            if d["object_id"] not in triggered:
                cur = missed.get(d["object_id"])
                if cur is None or d["area_percent"] > cur["area_percent"]:
                    missed[d["object_id"]] = d
        for d in sorted(missed.values(), key=lambda d: -d["area_percent"])[:5]:
            print(f"  (no event) {d['object_id']} {d['class']} max area="
                  f"{d['area_percent']}% state={d['state']} "
                  f"persist={d['persistence_frames']} triggers={d['triggers']}")


if __name__ == "__main__":
    main(sys.argv[1:])
