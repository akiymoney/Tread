"""Scene understanding for Trae: one evolving picture of the road, built from Tread Lab's snapshots.

Pure functions, standard library only, no network. It sits between perception
(BaYou-Light detections and growth) and the language model. Positions are camera-view
only (where a box appears in the image); lane/path recognition was removed in
the detection reset, so nothing here places objects relative to a lane or path.

Nothing here measures anything or controls anything. Absence of evidence is
never reported as safety.
"""
import re

QUICK_TTC = 3.0       # experimental time-to-contact (s) at or under which "getting closer" is "quickly"
MAX_CHANGES = 5       # the model hears about the most important few, not everything
MAX_OBJECTS = 20

PEOPLE = {"person"}
ANIMALS = {"dog", "cat", "horse", "cow", "sheep", "bird", "bear", "elephant", "zebra", "giraffe"}
VEHICLES = {"car", "truck", "bus", "train", "van", "suv", "taxi", "vehicle"}



# --- where things are -------------------------------------------------------------------------
# Observation only: positions, never movement, never distance. An object is placed by
# camera view only: where it appears in the image; makes no claim about the road or our lane.
# "upper" / "lower" part of the image is a plain image position (the row of the box's bottom edge).
# It is NOT near / far and is never reported as distance.
REGION_LEFT = 0.38     # box centre-x (share of frame width) below this: left of the view
REGION_RIGHT = 0.62    # above this: right of the view
UPPER_BELOW = 0.56     # box bottom edge above this row (smaller y): upper part of the image
HYST = 0.04            # an object keeps its previous region/band until it is this far past the boundary
GROUP_ORDER = {"person": 0, "vehicle": 1, "other": 2}   # unknown objects and animals stay individually itemized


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
    if lab in VEHICLES:
        return "vehicle"
    return "other"


def _what(o, g):
    if g == "person":
        return "pedestrian"
    if g == "unknown":
        return "unknown object"
    return _clean(o.get("label"))


def _alert(o):
    """0 none, 1 getting closer steadily, 2 getting closer quickly. Only growth we trust."""
    g = o.get("growth") if isinstance(o.get("growth"), dict) else {}
    ttc = g.get("time_to_contact_s_experimental")
    if g.get("trend") != "growing" or g.get("growth_confidence") != "high" or not isinstance(ttc, (int, float)):
        return 0
    return 2 if ttc <= QUICK_TTC else 1


def _items(snap):
    items = []
    for o in (snap.get("objects") or [])[:MAX_OBJECTS]:
        if not isinstance(o, dict):
            continue
        g = _group(o)
        a = _alert(o)
        cx = _frac(o.get("center_x"))
        if a == 2 and not (cx is not None and REGION_LEFT <= cx <= REGION_RIGHT):
            a = 1  # critical only for middle of view; side/unknown caps at caution
        items.append({"id": o.get("id"), "group": g, "alert": a, "what": _what(o, g)})
    return items


def _words(n):
    return {1: "one", 2: "two"}.get(n) or ("a few" if n <= 4 else "several" if n <= 8 else "many")


def _plural(g):
    return {"vehicle": "vehicles", "person": "people", "animal": "animals",
            "unknown": "unknown objects", "other": "other objects"}[g]


def _itemize(it):
    return it["alert"] > 0 or it["group"] in ("person", "animal", "unknown")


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


def _placed(snap, prev_pos=None):
    """Where each object appears in the camera view. Never a lane/path claim."""
    prev_pos = prev_pos if isinstance(prev_pos, dict) else {}
    out = []
    for o in (snap.get("objects") or [])[:MAX_OBJECTS]:
        if not isinstance(o, dict):
            continue
        g = _group(o)
        oid = str(o.get("id"))[:40] if o.get("id") else None
        pr = prev_pos.get(oid) if oid else None
        pr = pr if isinstance(pr, list) and len(pr) == 2 else [None, None]
        region = _region(_frac(o.get("center_x")), pr[0])
        band = _vband(_frac(o.get("bottom_y")), pr[1])
        out.append({"id": oid, "group": g, "basis": "camera view",
                    "where": _view_phrase(region, band), "pos": [region, band]})
    return out


def _coarse(n):
    return "one" if n == 1 else "a few" if n <= 4 else "several" if n <= 8 else "many"


def _count_word(g, n):
    """Pedestrians are counted exactly up to three (it matters most for them); everything else stays coarse."""
    if g == "person":
        return {1: "one", 2: "two", 3: "three"}.get(n) or ("several" if n <= 8 else "many")
    return _coarse(n)


def _noun(g, n):
    one = {"person": "pedestrian", "vehicle": "vehicle", "other": "object"}[g]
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
    rows = sorted(_tally(placed).items(), key=lambda kv: (GROUP_ORDER[kv[0][0]], kv[0][1]))
    return [{"detected": _noun(g, n), "count": _count_word(g, n), "where": w, "basis": b} for (g, w, b), n in rows]


def _group_counts(placed):
    """Groups whose changes we track. Objects whose position we do not know are left out."""
    skip = (UNKNOWN_VIEW,)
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


def describe(items, snap, placed=None):
    listed, others = [], {}
    where_by_id = {p["id"]: p["where"] for p in (placed or []) if p["id"]}
    for it in items:
        where = where_by_id.get(str(it["id"])[:40]) if it["id"] else None
        if _itemize(it):
            d = {"what": it["what"], "where": where or UNKNOWN_VIEW}
            if it["alert"]:
                d["getting_closer"] = "quickly" if it["alert"] == 2 else "steadily"
            listed.append(d)
        else:
            key = where or UNKNOWN_VIEW
            others.setdefault(key, {}).setdefault(it["group"], 0)
            others[key][it["group"]] += 1
    summary = {w: {_plural(g): _words(n) for g, n in gs.items()} for w, gs in others.items()}
    total = snap.get("objects_total")
    extra = total - len(snap.get("objects") or []) if isinstance(total, int) else 0
    if extra > 0:
        summary["more objects not itemized"] = _words(extra)
    sit = {"itemized": listed, "everything_else": summary}
    if placed is not None:
        sit["detections_by_position"] = _detections(placed)
        sit["detections_are_minimums"] = extra > 0 or len(snap.get("objects") or []) > MAX_OBJECTS
    return sit


def level_of(items):
    if any(i["alert"] == 2 for i in items):
        return "critical"
    if any(i["alert"] for i in items):
        return "caution"
    return "info"


def state_of(snap, items, placed=None):
    where_by_id = {p["id"]: p["where"] for p in (placed or []) if p["id"]}
    objs = {str(i["id"])[:40]: [i["group"], where_by_id.get(str(i["id"])[:40], UNKNOWN_VIEW), i["alert"], i["what"]]
            for i in items if i["id"]}
    total = snap.get("objects_total")
    trunc = isinstance(total, int) and total > len(snap.get("objects") or [])
    clip = snap.get("clip") if isinstance(snap.get("clip"), dict) else {}
    t = clip.get("seconds") if isinstance(clip.get("seconds"), (int, float)) else 0.0
    st = {"t": t, "objs": objs, "truncated": bool(trunc)}
    if placed is not None:
        st["pos"] = {p["id"]: p["pos"] for p in placed if p["id"] and p["pos"] != [None, None]}
        st["grp"] = _group_counts(placed)
    return st


def _valid_prev(p):
    if not isinstance(p, dict) or not isinstance(p.get("objs"), dict) or not isinstance(p.get("t"), (int, float)):
        return None
    for v in p["objs"].values():
        if not (isinstance(v, list) and len(v) == 4 and v[0] in ("vehicle", "person", "animal", "unknown", "other")
                and isinstance(v[1], str) and v[2] in (0, 1, 2)):
            return None
    return p


def _diff_all(prev, cur):
    """Every change since the previous look as (priority, text), unsorted."""
    out = []
    for oid, (g, where, a, what) in cur["objs"].items():
        old = prev["objs"].get(oid)
        if old is None:
            if g in ("person", "animal", "unknown"):
                out.append((1 if g == "person" else 3, "new %s %s" % (what, where)))
            continue
        oa = old[2]
        if a > oa:
            out.append((0 if a == 2 else 2, "%s %s is getting closer, %s" % (what, where, "quickly" if a == 2 else "steadily")))
    if not cur["truncated"]:
        for oid, (g, where, a, what) in prev["objs"].items():
            if oid not in cur["objs"] and (a or g in ("person", "animal", "unknown")):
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
    items = _items(snap)
    prev = _valid_prev(previous)
    placed = _placed(snap, prev.get("pos") if prev else None)
    cur = state_of(snap, items, placed)
    if prev is None or cur["t"] < prev["t"]:      # first look, or the clip was rewound or looped
        changes = ["first look at this moment: give a short opening status of the scene"]
    else:
        found = _diff_all(prev, cur)
        if _valid_groups(prev.get("grp")):         # a state from before this feature has no groups: nothing to compare yet
            found += diff_groups(prev["grp"], cur["grp"])
        changes = _finish(found)
    sit = describe(items, snap, placed)
    nav = _nav(snap)
    if nav:
        sit["navigation"] = nav
    return {"state": cur, "situation": sit, "changes": changes, "level": level_of(items)}
