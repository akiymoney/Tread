"""Scene understanding for Trae: one evolving picture of the road, built from Tread Lab's snapshots.

Pure functions, standard library only, no network. It sits between perception (YOLO, lanes,
occupancy, growth) and the language model, so the model never has to rebuild the situation
from raw numbers. It does three jobs:

  1. GROUP    ten uncertain cars become "a few vehicles beside the path"; only what matters is itemized.
  2. REMEMBER compare this look with the previous one (the client sends it back) to find what CHANGED.
  3. GATE     no change means no message. Silence is the default.

Nothing here measures anything or controls anything. Absence of evidence is never reported as
safety: when the path estimate is not trustworthy, objects are "relation unknown", not "clear".
"""
import re

TRUST_CONF = 0.7      # same bar occupancy.py uses before it makes an inside/outside call
QUICK_TTC = 3.0       # experimental time-to-contact (s) at or under which "getting closer" is "quickly"
MAX_CHANGES = 5       # the model hears about the most important few, not everything
MAX_OBJECTS = 20

PEOPLE = {"person"}
ANIMALS = {"dog", "cat", "horse", "cow", "sheep", "bird", "bear", "elephant", "zebra", "giraffe"}
BIKES = {"bicycle", "motorcycle"}
VEHICLES = {"car", "truck", "bus", "train", "van", "suv", "taxi"}

PATH_NOTES = {
    "lane_path_fresh": "lane path is fresh but its confidence is low",
    "lane_path_held_through_a_gap": "lane lines were briefly lost and the last path is being held",
    "one_lane_line_other_side_assumed": "only one lane line is visible and the other side is assumed",
    "fallback_straight_ahead_estimate": "lane lines are too unsteady, so the path is a straight-ahead fallback",
    "straight_ahead_estimate_not_lane_detection": "the path is a straight-ahead estimate, not lane detection",
    "path_supplied_with_data": "the path came with the data file, not from lane detection",
}

WHERE = {
    "on_path": "on our estimated path",
    "edge": "at the edge of our estimated path",
    "beside": "beside our estimated path",
    "far": "far ahead, beyond where the path estimate reaches",
    "unplaced": "ahead, with its relation to our path unknown",
}


# --- where things are -------------------------------------------------------------------------
# Observation only: positions, never movement, never distance. An object is placed one of two ways:
#   "estimated path"  relative to the lane corridor, ONLY when the path is reliable (same bar as occupancy.py)
#   "camera view"     where it appears in the image; makes no claim about the road or our lane
# "upper" / "lower" part of the image is a plain image position (the row of the box's bottom edge).
# It is NOT near / far and is never reported as distance.
REGION_LEFT = 0.38     # box centre-x (share of frame width) below this: left of the view
REGION_RIGHT = 0.62    # above this: right of the view
UPPER_BELOW = 0.56     # box bottom edge above this row (smaller y): upper part of the image
HYST = 0.04            # an object keeps its previous region/band until it is this far past the boundary
GROUP_ORDER = {"person": 0, "vehicle": 1, "bike": 2, "other": 3}   # unknown objects and animals stay individually itemized
PATH_SIDE_WHERE = {"left": "to the left of our estimated path", "right": "to the right of our estimated path"}


def _clean(s, default="object"):
    s = re.sub(r"[^a-z ]", "", str(s or "").lower()).strip()[:20]
    return s or default


def _group(o):
    if o.get("unknown_obstacle"):
        return "unknown"
    lab = _clean(o.get("label"))
    if lab in PEOPLE:
        return "person"
    if lab in ANIMALS:
        return "animal"
    if lab in BIKES:
        return "bike"
    if lab in VEHICLES:
        return "vehicle"
    return "other"


def _what(o, g):
    if g == "person":
        return "pedestrian"
    if g == "unknown":
        return "unknown object"
    return _clean(o.get("label"))


def _path(snap):
    p = snap.get("path") if isinstance(snap.get("path"), dict) else {}
    status = str(p.get("status") or "")
    conf = p.get("experimental_confidence")
    conf = conf if isinstance(conf, (int, float)) else 0.0
    reliable = status == "lane_path_fresh" and conf >= TRUST_CONF
    return reliable, PATH_NOTES.get(status, "the path estimate is unavailable")


def _zone(o, reliable):
    if not reliable:
        return "unplaced"
    ip = o.get("in_path")
    if ip == "inside":
        return "on_path"
    if ip == "outside":
        return "beside"
    if ip == "uncertain":
        why = str(o.get("in_path_reason") or "")
        if "straddle" in why:
            return "edge"
        if "farther" in why:
            return "far"
    return "unplaced"


def _alert(o, zone):
    """0 none, 1 getting closer steadily, 2 getting closer quickly. Only growth we trust, only where it matters.
    Things beside the path grow in view simply because we are driving toward them, so they never alert."""
    g = o.get("growth") if isinstance(o.get("growth"), dict) else {}
    ttc = g.get("time_to_contact_s_experimental")
    if g.get("trend") != "growing" or g.get("growth_confidence") != "high" or not isinstance(ttc, (int, float)):
        return 0
    if zone == "beside":
        return 0
    quick = ttc <= QUICK_TTC
    if zone == "far" and not quick:
        return 0
    return 2 if quick else 1


def _items(snap):
    reliable, note = _path(snap)
    items = []
    for o in (snap.get("objects") or [])[:MAX_OBJECTS]:
        if not isinstance(o, dict):
            continue
        g = _group(o)
        z = _zone(o, reliable)
        items.append({"id": o.get("id"), "group": g, "zone": z, "alert": _alert(o, z), "what": _what(o, g)})
    return reliable, note, items


def _words(n):
    return {1: "one", 2: "two"}.get(n) or ("a few" if n <= 4 else "several" if n <= 8 else "many")


def _plural(g):
    return {"vehicle": "vehicles", "person": "people", "bike": "bikes", "animal": "animals",
            "unknown": "unknown objects", "other": "other objects"}[g]


def _itemize(it):
    return it["zone"] in ("on_path", "edge") or it["alert"] > 0 or it["group"] in ("person", "animal", "unknown")


def _frac(v):
    """A 0..1 number or None. Anything else (missing, NaN, text, out of range) is treated as unknown."""
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and 0.0 <= v <= 1.0 else None


def _region(cx, prev):
    if cx is None:
        return None
    if prev == "left" and cx < REGION_LEFT + HYST:
        return "left"
    if prev == "right" and cx > REGION_RIGHT - HYST:
        return "right"
    if prev == "middle" and REGION_LEFT - HYST <= cx <= REGION_RIGHT + HYST:
        return "middle"
    return "left" if cx < REGION_LEFT else "right" if cx > REGION_RIGHT else "middle"


def _vband(by, prev):
    if by is None:
        return None
    if prev == "upper" and by < UPPER_BELOW + HYST:
        return "upper"
    if prev == "lower" and by > UPPER_BELOW - HYST:
        return "lower"
    return "upper" if by < UPPER_BELOW else "lower"


UNKNOWN_VIEW = "ahead, with its position in our view unknown"


def _view_phrase(region, band):
    if region is None:
        return UNKNOWN_VIEW
    if band == "upper":
        return "in the upper %s part of our view" % region
    return {"left": "on the left side of our view", "middle": "in the middle of our view",
            "right": "on the right side of our view"}[region]


def _placed(snap, reliable, prev_pos=None):
    """Where each object is. A path-relative phrase needs a reliable path AND the occupancy module's own call;
    everything else falls back to the camera view, which never mentions our lane or path."""
    prev_pos = prev_pos if isinstance(prev_pos, dict) else {}
    out = []
    for o in (snap.get("objects") or [])[:MAX_OBJECTS]:
        if not isinstance(o, dict):
            continue
        g, z = _group(o), _zone(o, reliable)
        oid = str(o.get("id"))[:40] if o.get("id") else None
        pr = prev_pos.get(oid) if oid else None
        pr = pr if isinstance(pr, list) and len(pr) == 2 else [None, None]
        region = _region(_frac(o.get("center_x")), pr[0])
        band = _vband(_frac(o.get("bottom_y")), pr[1])
        side = o.get("path_side") if o.get("path_side") in ("left", "right") else None
        if reliable and z in ("on_path", "edge"):
            basis, where = "estimated path", WHERE[z]
        elif reliable and z == "beside" and side:
            basis, where = "estimated path", PATH_SIDE_WHERE[side]
        else:
            basis, where = "camera view", _view_phrase(region, band)
        out.append({"id": oid, "group": g, "zone": z, "basis": basis, "where": where, "pos": [region, band]})
    return out


def _coarse(n):
    return "one" if n == 1 else "a few" if n <= 4 else "several" if n <= 8 else "many"


def _count_word(g, n):
    """Pedestrians are counted exactly up to three (it matters most for them); everything else stays coarse."""
    if g == "person":
        return {1: "one", 2: "two", 3: "three"}.get(n) or ("several" if n <= 8 else "many")
    return _coarse(n)


def _noun(g, n):
    one = {"person": "pedestrian", "vehicle": "vehicle", "bike": "bike", "other": "object"}[g]
    return one if n == 1 else one + "s"


def _tally(placed):
    t = {}
    for p in placed:
        if p["group"] in GROUP_ORDER:
            k = (p["group"], p["where"], p["basis"])
            t[k] = t.get(k, 0) + 1
    return t


def _detections(placed):
    """Counts and positions for the model. These are DETECTIONS in the current look, not confirmed individuals."""
    rows = sorted(_tally(placed).items(), key=lambda kv: (GROUP_ORDER[kv[0][0]], kv[0][2] != "estimated path", kv[0][1]))
    return [{"detected": _noun(g, n), "count": _count_word(g, n), "where": w, "basis": b} for (g, w, b), n in rows]


def _group_counts(placed):
    """Groups whose changes we track. On-path and edge objects are left out (diff() already reports those), and so are
    objects whose position we do not know: a group message with no position says nothing diff() has not already said."""
    skip = (WHERE["on_path"], WHERE["edge"], UNKNOWN_VIEW)
    return {"%s|%s" % (g, w): n for (g, w, b), n in _tally(placed).items() if w not in skip}


def _valid_groups(g):
    return isinstance(g, dict) and all(
        isinstance(k, str) and k.split("|", 1)[0] in GROUP_ORDER and "|" in k
        and isinstance(v, int) and not isinstance(v, bool) and 0 < v < 100 for k, v in g.items())


def diff_groups(prev_g, cur_g):
    """Group-level changes as (priority, text). Appearing groups and growing counts are reported. A count that
    only drops is not (a missed detection is not news), and only pedestrian groups are reported as gone."""
    out = []
    for k, n in cur_g.items():
        g, where = k.split("|", 1)
        old = prev_g.get(k, 0)
        prio = 2 if g == "person" else 4
        if old == 0:
            out.append((prio, "now detecting %s %s %s" % (_count_word(g, n), _noun(g, n), where)))
        elif n > old and _count_word(g, n) != _count_word(g, old):
            out.append((prio, "%s detections %s went up from %s to %s" % (_noun(g, 1), where, _count_word(g, old), _count_word(g, n))))
    for k in prev_g:
        g, where = k.split("|", 1)
        if g == "person" and k not in cur_g:
            out.append((5, "no longer detecting pedestrians %s (that does not mean nobody is there)" % where))
    return out


def describe(reliable, note, items, snap, placed=None):
    listed, others = [], {}
    for it in items:
        if _itemize(it):
            d = {"what": it["what"], "where": WHERE[it["zone"]]}
            if it["alert"]:
                d["getting_closer"] = "quickly" if it["alert"] == 2 else "steadily"
            listed.append(d)
        else:
            others.setdefault(it["zone"], {}).setdefault(it["group"], 0)
            others[it["zone"]][it["group"]] += 1
    summary = {WHERE[z]: {_plural(g): _words(n) for g, n in gs.items()} for z, gs in others.items()}
    total = snap.get("objects_total")
    extra = total - len(snap.get("objects") or []) if isinstance(total, int) else 0
    if extra > 0:
        summary["more objects not itemized"] = _words(extra)
    sit = {"path": "reliable" if reliable else "unreliable",
           "path_note": note,
           "nothing_on_estimated_path": reliable and not any(i["zone"] == "on_path" for i in items),
           "itemized": listed,
           "everything_else": summary}
    if placed is not None:
        sit["detections_by_position"] = _detections(placed)
        sit["detections_are_minimums"] = extra > 0 or len(snap.get("objects") or []) > MAX_OBJECTS
    return sit


def level_of(reliable, items):
    if reliable and any(i["zone"] == "on_path" and i["alert"] == 2 for i in items):
        return "critical"
    if (not reliable) or any(i["zone"] in ("on_path", "edge") or i["alert"] for i in items):
        return "caution"
    return "info"


def state_of(snap, reliable, note, items, placed=None):
    objs = {str(i["id"])[:40]: [i["group"], i["zone"], i["alert"], i["what"]] for i in items if i["id"]}
    total = snap.get("objects_total")
    trunc = isinstance(total, int) and total > len(snap.get("objects") or [])
    clip = snap.get("clip") if isinstance(snap.get("clip"), dict) else {}
    t = clip.get("seconds") if isinstance(clip.get("seconds"), (int, float)) else 0.0
    st = {"t": t, "reliable": reliable, "objs": objs, "truncated": bool(trunc)}
    if placed is not None:     # additive: older clients that send back a state without these keys still work
        st["pos"] = {p["id"]: p["pos"] for p in placed if p["id"] and p["pos"] != [None, None]}
        st["grp"] = _group_counts(placed)
    return st


def _valid_prev(p):
    if not isinstance(p, dict) or not isinstance(p.get("objs"), dict) or not isinstance(p.get("t"), (int, float)):
        return None
    for v in p["objs"].values():
        if not (isinstance(v, list) and len(v) == 4 and v[0] in ("vehicle", "person", "bike", "animal", "unknown", "other")
                and v[1] in WHERE and v[2] in (0, 1, 2)):
            return None
    return p


def _diff_all(prev, cur):
    """Every change since the previous look as (priority, text), unsorted."""
    out = []
    if prev["reliable"] and not cur["reliable"]:
        out.append((1, "the path estimate just became unreliable, so objects can no longer be placed relative to our lane"))
    elif cur["reliable"] and not prev["reliable"]:
        out.append((2, "the path estimate is reliable again"))
    path_flip = prev["reliable"] != cur["reliable"]
    for oid, (g, z, a, what) in cur["objs"].items():
        old = prev["objs"].get(oid)
        if old is None:
            if g in ("person", "animal", "unknown") or z in ("on_path", "edge"):
                out.append((0 if z == "on_path" else 1 if z == "edge" or g == "person" else 3,
                            "new %s %s" % (what, WHERE[z])))
            continue
        og, oz, oa, _ = old
        if oz != z and not (path_flip and "unplaced" in (oz, z)):
            if z == "on_path":
                out.append((0, "%s moved onto our estimated path" % what))
            elif z == "edge":
                out.append((1, "%s is now at the edge of our estimated path" % what))
            elif oz in ("on_path", "edge") and z in ("beside", "far"):
                out.append((4, "%s is no longer on our estimated path" % what))
        if a > oa:
            out.append((0 if a == 2 else 2, "%s %s is getting closer, %s" % (what, WHERE[z], "quickly" if a == 2 else "steadily")))
    if not cur["truncated"]:
        for oid, (g, z, a, what) in prev["objs"].items():
            if oid not in cur["objs"] and (z in ("on_path", "edge") or a or g in ("person", "animal", "unknown")):
                out.append((5, "%s is no longer detected (it may have left view or been missed, which is not the same as safe)" % what))
    return out


def _finish(out):
    out = sorted(out, key=lambda x: x[0])
    seen, res = set(), []
    for _, t in out:
        if t not in seen:
            seen.add(t)
            res.append(t)
    return res[:MAX_CHANGES]


def diff(prev, cur):
    """What changed since the previous look, as plain statements, most important first."""
    return _finish(_diff_all(prev, cur))


def _text(s, n=80):
    """Street names and distances come from the map service: keep plain characters only."""
    return re.sub(r"[^A-Za-z0-9 .,:'\-]", "", str(s or "")).strip()[:n]


def _nav(snap):
    """Route facts from the navigation card, as context for the model. Context only: it never creates a 'change'."""
    n = snap.get("navigation")
    if not isinstance(n, dict) or not n.get("active"):
        return None
    if n.get("off_route"):
        return {"status": "off the planned route"}
    out = {"status": "following the planned route" if n.get("live") else "route preview only, not live"}
    for key, field in (("next_maneuver", "next_turn"), ("distance_to_maneuver", "distance_to_next_turn"),
                       ("remaining_trip", "rest_of_trip"), ("destination", "destination")):
        v = _text(n.get(key))
        if v:
            out[field] = v
    return out


def analyze(snap, previous=None):
    """Return {"state", "situation", "changes", "level"}. changes is [] when nothing worth saying happened."""
    reliable, note, items = _items(snap)
    prev = _valid_prev(previous)
    placed = _placed(snap, reliable, prev.get("pos") if prev else None)
    cur = state_of(snap, reliable, note, items, placed)
    if prev is None or cur["t"] < prev["t"]:      # first look, or the clip was rewound or looped
        changes = ["first look at this moment: give a short opening status of the scene"]
    else:
        found = _diff_all(prev, cur)
        if _valid_groups(prev.get("grp")):         # a state from before this feature has no groups: nothing to compare yet
            found += diff_groups(prev["grp"], cur["grp"])
        changes = _finish(found)
    sit = describe(reliable, note, items, snap, placed)
    nav = _nav(snap)
    if nav:
        sit["navigation"] = nav
    return {"state": cur, "situation": sit, "changes": changes, "level": level_of(reliable, items)}
