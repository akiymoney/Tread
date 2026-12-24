"""Offline significance engine: which detections deserve Trae's voice, and why.

Pure functions, standard library only. No camera, network, voice, or UI.
Input is ordered sidecar frames; output is one explainable decision per
observation. Measurements stay independent (position, area, growth,
persistence, track state) and every decision carries its triggers and
reason, so any narration is reproducible from the sidecar alone.

This decides visual significance only. It is not a collision prediction,
never claims distance or lane, and never suppresses a detection: boxes
render immediately regardless; only narration is gated here.

Thresholds are preliminary, tuned mechanically against the three
2026-12-23 TV-test recordings (two highway, one downtown Houston).
Person thresholds are unvalidated: no genuine pedestrian has been
recorded yet.
"""
import statistics

# --- preliminary thresholds (see module docstring) -------------------------
VEHICLE_AREA_FLOOR = 1.0      # % of frame: center vehicle worth mentioning
VEHICLE_PROMINENT_AREA = 5.0  # % of frame: prominent anywhere in view
VEHICLE_HUGE_AREA = 10.0      # % of frame: confirmed alone is enough
PERSON_LONG_AXIS = 15.0       # % of frame long axis (unvalidated)
GROWTH_RATIO = 2.0            # recent median area / baseline median area
GROWTH_SUSTAIN = 1.5          # both recent areas >= this x baseline (jitter guard)
GROWTH_AREA_MIN = 0.25        # % of frame: growth below this is noise.
                              # Evidence (2026-12-23 replays): smallest genuine
                              # approaching-car growth trigger was 0.33% area
                              # (highway obj_029, fired 2 frames late at the old
                              # 0.5 floor); largest bogus regrowth was 0.17%
                              # (downtown obj_006, ID jumped truck->car). 0.25
                              # sits in that gap; counts unchanged 4/1/6.
PERSISTENCE_MIN = 3           # observations in current segment
GAP_RESET_FRAMES = 5          # absence longer than this starts a new segment
REARM_CLEAR_OBS = 3           # consecutive non-eligible obs before re-emitting
REARM_ABSENT_FRAMES = 3       # consecutive absent frames before re-emitting


def _thresholds():
    """Threshold values in force, recorded on every decision for replay."""
    return {
        "vehicle_area_floor_percent": VEHICLE_AREA_FLOOR,
        "vehicle_prominent_area_percent": VEHICLE_PROMINENT_AREA,
        "vehicle_huge_area_percent": VEHICLE_HUGE_AREA,
        "person_long_axis_percent": PERSON_LONG_AXIS,
        "growth_ratio": GROWTH_RATIO,
        "growth_sustain": GROWTH_SUSTAIN,
        "growth_area_min_percent": GROWTH_AREA_MIN,
        "persistence_min": PERSISTENCE_MIN,
        "gap_reset_frames": GAP_RESET_FRAMES,
        "rearm_clear_obs": REARM_CLEAR_OBS,
        "rearm_absent_frames": REARM_ABSENT_FRAMES,
    }


def _failed(frame):
    """Detection failed on this frame: no evidence about objects at all."""
    if not isinstance(frame, dict):
        return False
    if frame.get("error") or frame.get("detection_error"):
        return True
    inner = frame.get("frame")
    return isinstance(inner, dict) and bool(inner.get("error"))


def _boxes(frame):
    if isinstance(frame, dict):
        inner = frame.get("frame")
        if isinstance(inner, dict):
            return inner.get("boxes") or []
        return frame.get("boxes") or []
    if isinstance(frame, (list, tuple)):
        return list(frame)
    return []


def _third(v, names):
    if v < 1.0 / 3.0:
        return names[0]
    if v > 2.0 / 3.0:
        return names[2]
    return names[1]


def _growth(areas):
    """(ratio, sustained) from median of last two vs median of prior (<=3).

    Two elevated observations are required, so a single-frame box spike
    (common downtown) cannot read as rapid growth.
    """
    if len(areas) < 3:
        return None, False
    baseline = statistics.median(areas[-5:-2])
    recent = areas[-2:]
    if baseline <= 0:
        return None, False
    ratio = statistics.median(recent) / baseline
    sustained = min(recent) >= GROWTH_SUSTAIN * baseline
    return ratio, sustained


def evaluate(frames):
    """Ordered sidecar frames -> list of decision dicts, one per observation.

    narration_eligible is the raw per-observation verdict;
    narration_event is the deduped emit (once per object until it clears
    for REARM_CLEAR_OBS consecutive non-eligible observations, or vanishes
    for REARM_ABSENT_FRAMES consecutive absent frames).
    """
    tracks = {}   # id -> {areas, last_frame, clear, armed}
    decisions = []
    lf = -1  # logical frame: counts only frames detection actually ran on
    for fi, frame in enumerate(frames):
        if _failed(frame):
            # Not an empty road and not objects vanishing: no absence,
            # no rearm, no segment reset. The next good frame resumes
            # exactly where the last good one left off.
            continue
        lf += 1
        seen = set()
        seq = frame.get("seq") if isinstance(frame, dict) else None
        for b in _boxes(frame):
            if not isinstance(b, dict):
                continue
            try:
                x, y, w, h = (float(b[k]) for k in ("x", "y", "w", "h"))
            except (KeyError, TypeError, ValueError):
                continue
            oid = b.get("id")
            seen.add(oid)
            label = b.get("track_label") or b.get("label") or "object"
            kind = b.get("kind") or ("person" if label == "Person" else "vehicle")
            area = w * h * 100.0
            long_axis = max(w, h) * 100.0
            cx, cy = x + w / 2.0, y + h / 2.0

            t = tracks.get(oid)
            absent_before = 0
            if t is None or lf - t["last_frame"] > GAP_RESET_FRAMES:
                t = tracks[oid] = {"areas": [], "last_frame": lf,
                                   "clear": 0, "armed": True, "absent": 0}
            else:
                absent_before = lf - t["last_frame"] - 1
                if absent_before >= REARM_ABSENT_FRAMES:
                    # Vanished long enough: rearm explicitly, even though
                    # no ineligible observation was ever recorded.
                    t["armed"] = True
                    t["clear"] = 0
            t["absent"] = 0
            t["areas"].append(area)
            t["last_frame"] = lf
            persistence = len(t["areas"])
            ratio, sustained = _growth(t["areas"])

            confirmed = b.get("state") == "confirmed"
            center = 1.0 / 3.0 <= cx <= 2.0 / 3.0
            near_center = 0.25 <= cx <= 0.75
            if kind == "person":
                area_floor = long_axis >= PERSON_LONG_AXIS
                prominent = area_floor
                huge = False
            else:
                area_floor = area >= VEHICLE_AREA_FLOOR
                prominent = area >= VEHICLE_PROMINENT_AREA
                huge = area >= VEHICLE_HUGE_AREA
            rapid = bool(ratio is not None and ratio >= GROWTH_RATIO
                         and sustained and area >= GROWTH_AREA_MIN)
            persistent = persistence >= PERSISTENCE_MIN

            triggers = {
                "confirmed_track": confirmed,
                "persistent": persistent,
                "center_position": center,
                "near_center_position": near_center,
                "area_floor": area_floor,
                "prominent_area": prominent,
                "huge_area": huge,
                "rapid_growth": rapid,
                "growth_sustained": sustained,
            }
            eligible = bool(confirmed and (
                (huge)
                or (persistent and prominent)
                or (persistent and center and area_floor)
                or (persistent and near_center and rapid)
            ))
            if not eligible:
                reason = None
            elif huge and not persistent:
                reason = "huge_confirmed"
            elif rapid and near_center and not (center and area_floor):
                reason = "rapid_growth_near_center"
            elif prominent and not center:
                reason = "prominent_area"
            elif center and area_floor:
                reason = "center_prominent"
            else:
                reason = "prominent_area"

            event = bool(eligible and t["armed"])
            if event:
                t["armed"] = False
                t["clear"] = 0
            elif eligible:
                t["clear"] = 0
            else:
                t["clear"] += 1
                if t["clear"] >= REARM_CLEAR_OBS:
                    t["armed"] = True

            decisions.append({
                "frame_index": fi,
                "seq": seq,
                "object_id": oid,
                "class": label,
                "kind": kind,
                "state": b.get("state"),
                "confidence": b.get("conf"),
                "position": {
                    "horizontal": _third(cx, ("left", "center", "right")),
                    "vertical": _third(cy, ("upper", "middle", "lower")),
                    "center_x": round(cx, 4),
                    "center_y": round(cy, 4),
                },
                "area_percent": round(area, 4),
                "width_percent": round(w * 100.0, 3),
                "height_percent": round(h * 100.0, 3),
                "long_axis_percent": round(long_axis, 3),
                "growth_ratio": round(ratio, 3) if ratio is not None else None,
                "persistence_frames": persistence,
                "absent_frames_before": absent_before,
                "triggers": triggers,
                "thresholds": _thresholds(),
                "narration_eligible": eligible,
                "narration_event": event,
                "reason": reason if eligible else None,
            })
        for oid, t in tracks.items():
            if oid not in seen:
                t["absent"] = t.get("absent", 0) + 1
                if t["absent"] >= REARM_ABSENT_FRAMES:
                    t["armed"] = True
                    t["clear"] = 0
    return decisions


def events(frames):
    """Only the deduped narration events from evaluate()."""
    return [d for d in evaluate(frames) if d["narration_event"]]
