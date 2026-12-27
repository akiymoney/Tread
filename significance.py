"""Offline significance engine: replay recordings against the live rules.

Mirrors live Trae narration (index.html liveNarrate): confirmed only,
box area % of frame (w*h*100, the label value) above a per-class
threshold, placed by bottom-center in a 3x3 grid with the top row
silent. A zone-kind announces once when it becomes occupied and can
announce again only after 3 s empty; a count change alone never
announces, but the event records the zone-kind count. The very-close
tier (higher per-class area thresholds) announces when a zone-kind
first has a very-close object, even if already announced, once, and
re-arms after 3 s with no very-close object. Drop thresholds and
4%-past-the-line zone switching stop edge flicker, as live.

Pure functions, standard library only. Growth and persistence are still
measured and recorded on every decision, but no longer gate narration:
live v2 has no "getting closer" yet. This is not a collision
prediction, never claims distance or lane (center column is a screen
heuristic), and never suppresses a detection: boxes render regardless.
"""
import statistics

# --- live thresholds: [speak above, drop below] area % ---------------------
# One vehicle size set, picked by kind not label: BaYou-Light calls
# everything "Vehicle", and older Car/Truck/Bus recordings use it too.
# Three Fibonacci steps, in order of intensity: 3 near, 5 heads up, 8 very
# close. Each lets go one step lower, the first at its own size. Person
# sizes are their own. STEPS must match index.html LIVE_STEPS (a test compares).
STEPS = (3.0, 5.0, 8.0)
HEADS = (STEPS[1], STEPS[0])
AREA_THRESHOLDS = {
    "vehicle": (STEPS[0], STEPS[0]),
    "person": (0.5, 0.4),
}
VERY_CLOSE_THRESHOLDS = {   # [above, drop below] area %, as live
    "vehicle": (STEPS[2], STEPS[1]),
    "person": (3.0, 2.5),
}
ZONE_EDGE = 0.04          # fraction of frame past a grid line to switch zones
REARM_EMPTY_MS = 3000     # zone empty this long before it can re-announce
GROWTH_RATIO = 2.0        # measurement only (recorded, not a gate)
GROWTH_SUSTAIN = 1.5
GROWTH_AREA_MIN = 0.25
PERSISTENCE_MIN = 3
GAP_RESET_FRAMES = 5


def _thresholds():
    return {
        "area_thresholds_percent": {k: {"speak_above": v[0], "drop_below": v[1]}
                                    for k, v in AREA_THRESHOLDS.items()},
        "very_close_thresholds_percent": {
            k: {"speak_above": v[0], "drop_below": v[1]}
            for k, v in VERY_CLOSE_THRESHOLDS.items()},
        "zone_edge_fraction": ZONE_EDGE,
        "rearm_empty_ms": REARM_EMPTY_MS,
        "growth_ratio": GROWTH_RATIO,
        "growth_sustain": GROWTH_SUSTAIN,
        "growth_area_min_percent": GROWTH_AREA_MIN,
        "persistence_min": PERSISTENCE_MIN,
        "gap_reset_frames": GAP_RESET_FRAMES,
    }


def _failed(frame):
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


def _noun(kind, label):
    l = str(label or "").lower()
    if kind == "person":
        return "person"
    return l if l in ("truck", "bus", "vehicle") else "car"


def _zone_raw(cx, by):
    if by < 1.0 / 3.0:
        return None
    return "left" if cx < 1.0 / 3.0 else "ahead" if cx < 2.0 / 3.0 else "right"


def _zone(prev_zone, cx, by):
    """Bottom-center zone with 4%-past-the-line switching (live parity)."""
    zone = _zone_raw(cx, by)
    if prev_zone:
        if by < 1.0 / 3.0 - ZONE_EDGE:
            zone = None
        elif prev_zone == "left" and cx < 1.0 / 3.0 + ZONE_EDGE:
            zone = "left"
        elif prev_zone == "right" and cx >= 2.0 / 3.0 - ZONE_EDGE:
            zone = "right"
        elif prev_zone == "ahead" and 1.0 / 3.0 - ZONE_EDGE <= cx < 2.0 / 3.0 + ZONE_EDGE:
            zone = "ahead"
        if zone and by < 1.0 / 3.0:
            zone = prev_zone
    return zone


def _growth(areas):
    if len(areas) < 3:
        return None, False
    baseline = statistics.median(areas[-5:-2])
    recent = areas[-2:]
    if baseline <= 0:
        return None, False
    ratio = statistics.median(recent) / baseline
    return ratio, min(recent) >= GROWTH_SUSTAIN * baseline


def _frame_time_ms(frame, lf):
    if isinstance(frame, dict):
        for k in ("t_capture", "t_video_ms"):
            v = frame.get(k)
            if isinstance(v, (int, float)):
                return float(v)
    return lf * 1000.0  # no timestamp: assume ~1 fps live cadence


def evaluate(frames):
    """Ordered sidecar frames -> one decision dict per observation.

    narration_eligible: confirmed, in a speaking zone, area above the
    class threshold (or above its drop value if already qualifying).
    narration_event: this observation is the announcement for its
    zone-kind becoming occupied (biggest box wins), re-armed only
    after the zone-kind sat empty >= REARM_EMPTY_MS; or for its
    zone-kind first having a very-close object (largest very-close
    box wins, tier "very_close"), re-armed after >= REARM_EMPTY_MS
    with no very-close object. Event decisions carry tier and the
    zone-kind count; a count change alone is never an event.
    Failed frames are no evidence: they neither empty zones nor reset.
    """
    tracks = {}    # id -> {areas,last_frame,zone,qual}
    zones = {}     # "kind-zone" -> {occupied, empty_since, vc_occupied, vc_empty_since}
    decisions = []
    lf = -1
    for fi, frame in enumerate(frames):
        if _failed(frame):
            continue
        lf += 1
        now = _frame_time_ms(frame, lf)
        seq = frame.get("seq") if isinstance(frame, dict) else None
        frame_decisions = []
        occupied_now = {}
        for b in _boxes(frame):
            if not isinstance(b, dict):
                continue
            try:
                x, y, w, h = (float(b[k]) for k in ("x", "y", "w", "h"))
            except (KeyError, TypeError, ValueError):
                continue
            oid = b.get("id")
            label = b.get("track_label") or b.get("label") or "object"
            kind = b.get("kind") or ("person" if label == "Person" else "vehicle")
            noun = _noun(kind, label)
            area = round(w * h * 100.0, 4)
            cx, by = x + w / 2.0, y + h

            t = tracks.get(oid)
            if t is None or lf - t["last_frame"] > GAP_RESET_FRAMES:
                t = tracks[oid] = {"areas": [], "last_frame": lf,
                                   "zone": None, "qual": False, "vc": False, "hd": False}
                absent_before = 0
            else:
                absent_before = lf - t["last_frame"] - 1
            t["areas"].append(area)
            t["last_frame"] = lf
            persistence = len(t["areas"])
            ratio, sustained = _growth(t["areas"])

            confirmed = b.get("state") == "confirmed"
            row = kind if kind in AREA_THRESHOLDS else "vehicle"
            speak, drop = AREA_THRESHOLDS[row]
            vc_speak, vc_drop = VERY_CLOSE_THRESHOLDS[row]
            qual = bool(confirmed and kind in ("person", "vehicle")
                        and (area > speak or (t["qual"] and area >= drop)))
            vc = bool(qual and (area > vc_speak
                                or (t.get("vc") and area >= vc_drop)))
            hd = bool(vc or (qual and kind != "person" and (area > HEADS[0] or (t.get("hd") and area >= HEADS[1]))))
            zone = _zone(t["zone"] if t["qual"] else None, cx, by)
            t["zone"] = zone if qual else None
            t["qual"] = qual
            t["vc"] = vc and bool(zone)
            t["hd"] = hd and bool(zone)
            eligible = bool(qual and zone)
            very_close = bool(vc and zone)
            rapid = bool(ratio is not None and ratio >= GROWTH_RATIO
                         and sustained and area >= GROWTH_AREA_MIN)

            d = {
                "frame_index": fi,
                "seq": seq,
                "object_id": oid,
                "class": label,
                "kind": kind,
                "noun": noun,
                "state": b.get("state"),
                "confidence": b.get("conf"),
                "zone": zone if eligible else None,
                "position": {
                    "horizontal": "left" if cx < 1/3 else "center" if cx < 2/3 else "right",
                    "vertical": "upper" if by < 1/3 else "middle" if by < 2/3 else "lower",
                    "bottom_center_x": round(cx, 4),
                    "bottom_y": round(by, 4),
                },
                "area_percent": area,
                "width_percent": round(w * 100.0, 3),
                "height_percent": round(h * 100.0, 3),
                "growth_ratio": round(ratio, 3) if ratio is not None else None,
                "persistence_frames": persistence,
                "absent_frames_before": absent_before,
                "triggers": {
                    "confirmed_track": confirmed,
                    "area_above_threshold": area > speak,
                    "area_above_drop": area >= drop,
                    "very_close_above_threshold": area > vc_speak,
                    "very_close_above_drop": area >= vc_drop,
                    "speaking_zone": zone is not None,
                    "persistent": persistence >= PERSISTENCE_MIN,
                    "rapid_growth": rapid,
                    "growth_sustained": sustained,
                },
                "thresholds": _thresholds(),
                "narration_eligible": eligible,
                "very_close": very_close,
                "tier": ("very_close" if very_close
                         else "normal" if eligible else None),
                "step": (None if not eligible or kind == "person" else 3 if very_close else 2 if hd else 1),
                "count": 0,
                "narration_event": False,
                "reason": None,
            }
            frame_decisions.append(d)
            if eligible:
                key = f"{kind}-{zone}"
                cur = occupied_now.get(key)
                if cur is None:
                    cur = occupied_now[key] = {"count": 0, "biggest": d,
                                               "vc_biggest": None, "hd": False}
                cur["count"] += 1
                cur["hd"] = cur["hd"] or hd
                if area > cur["biggest"]["area_percent"]:
                    cur["biggest"] = d
                if very_close and (cur["vc_biggest"] is None
                                   or area > cur["vc_biggest"]["area_percent"]):
                    cur["vc_biggest"] = d
        for d in frame_decisions:
            if d["narration_eligible"]:
                d["count"] = occupied_now[f"{d['kind']}-{d['zone']}"]["count"]
        # zone occupancy transitions, as live: announce on empty->occupied
        # only if it had been empty >= 3 s (or never occupied); very-close
        # escalation announces even in an already-announced zone, once,
        # re-armed after 3 s with no very-close object.
        for key, info in occupied_now.items():
            z = zones.setdefault(key, {"occupied": False, "empty_since": None,
                                       "vc_occupied": False,
                                       "vc_empty_since": None, "hd_occupied": False,
                                       "hd_empty_since": None})
            normal_fresh = (not z["occupied"] and (z["empty_since"] is None
                            or now - z["empty_since"] >= REARM_EMPTY_MS))
            vc_fresh = (info["vc_biggest"] is not None
                        and not z["vc_occupied"]
                        and (z["vc_empty_since"] is None
                             or now - z["vc_empty_since"] >= REARM_EMPTY_MS))
            hd_fresh = (key == "vehicle-ahead" and info["hd"] and not z["hd_occupied"]
                        and (z["hd_empty_since"] is None
                             or now - z["hd_empty_since"] >= REARM_EMPTY_MS))
            if vc_fresh:
                d = info["vc_biggest"]
                d["narration_event"] = True
                d["tier"] = "very_close"
                d["count"] = info["count"]
                d["reason"] = f"{d['noun']}_{d['zone']}_very_close"
            elif normal_fresh or hd_fresh:
                d = info["biggest"]
                d["narration_event"] = True
                d["tier"] = "normal"
                d["count"] = info["count"]
                d["reason"] = f"{d['noun']}_{d['zone']}"
            z["occupied"] = True
            z["empty_since"] = None
            if info["vc_biggest"] is not None:
                z["vc_occupied"] = True
                z["vc_empty_since"] = None
            elif z["vc_occupied"]:
                z["vc_occupied"] = False
                z["vc_empty_since"] = now
            if info["hd"]:
                z["hd_occupied"] = True
                z["hd_empty_since"] = None
            elif z["hd_occupied"]:
                z["hd_occupied"] = False
                z["hd_empty_since"] = now
        for key, z in zones.items():
            if key not in occupied_now:
                if z["occupied"]:
                    z["occupied"] = False
                    z["empty_since"] = now
                if z["hd_occupied"]:
                    z["hd_occupied"] = False
                    z["hd_empty_since"] = now
                if z["vc_occupied"]:
                    z["vc_occupied"] = False
                    z["vc_empty_since"] = now
        seen = {d["object_id"] for d in frame_decisions}
        for oid, t in tracks.items():
            if oid not in seen:  # live keeps hysteresis only for present tracks
                t["qual"] = False
                t["vc"] = False
                t["hd"] = False
                t["zone"] = None
        decisions.extend(frame_decisions)
    return decisions


def events(frames):
    """Only the deduped narration events from evaluate()."""
    return [d for d in evaluate(frames) if d["narration_event"]]
