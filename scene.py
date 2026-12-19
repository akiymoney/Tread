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


def describe(reliable, note, items, snap):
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
    return sit


def level_of(reliable, items):
    if reliable and any(i["zone"] == "on_path" and i["alert"] == 2 for i in items):
        return "critical"
    if (not reliable) or any(i["zone"] in ("on_path", "edge") or i["alert"] for i in items):
        return "caution"
    return "info"


def state_of(snap, reliable, note, items):
    objs = {str(i["id"])[:40]: [i["group"], i["zone"], i["alert"], i["what"]] for i in items if i["id"]}
    total = snap.get("objects_total")
    trunc = isinstance(total, int) and total > len(snap.get("objects") or [])
    clip = snap.get("clip") if isinstance(snap.get("clip"), dict) else {}
    t = clip.get("seconds") if isinstance(clip.get("seconds"), (int, float)) else 0.0
    return {"t": t, "reliable": reliable, "objs": objs, "truncated": bool(trunc)}


def _valid_prev(p):
    if not isinstance(p, dict) or not isinstance(p.get("objs"), dict) or not isinstance(p.get("t"), (int, float)):
        return None
    for v in p["objs"].values():
        if not (isinstance(v, list) and len(v) == 4 and v[0] in ("vehicle", "person", "bike", "animal", "unknown", "other")
                and v[1] in WHERE and v[2] in (0, 1, 2)):
            return None
    return p


def diff(prev, cur):
    """What changed since the previous look, as plain statements, most important first."""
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
    out.sort(key=lambda x: x[0])
    seen, res = set(), []
    for _, t in out:
        if t not in seen:
            seen.add(t)
            res.append(t)
    return res[:MAX_CHANGES]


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
    cur = state_of(snap, reliable, note, items)
    prev = _valid_prev(previous)
    if prev is None or cur["t"] < prev["t"]:      # first look, or the clip was rewound or looped
        changes = ["first look at this moment: give a short opening status of the scene"]
    else:
        changes = diff(prev, cur)
    sit = describe(reliable, note, items, snap)
    nav = _nav(snap)
    if nav:
        sit["navigation"] = nav
    return {"state": cur, "situation": sit, "changes": changes, "level": level_of(reliable, items)}
