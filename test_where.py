"""Tests for the "where things are" increment: side-of-path, view-relative placement, evidence-based counts,
and the hard limits (no movement, no distance, no lane claims). Run with: python -m unittest test_where -v
Deterministic: no network, no model."""
import io
import json
import random
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import agent
import occupancy
import scene

# a corridor 0.30..0.70 wide at the bottom row (0.82), narrowing to 0.46..0.54 at its top (0.58)
LEFT = [(0.30, 0.82), (0.36, 0.74), (0.42, 0.66), (0.46, 0.58)]
RIGHT = [(0.70, 0.82), (0.64, 0.74), (0.58, 0.66), (0.54, 0.58)]
CORRIDOR = [list(p) for p in LEFT] + [list(p) for p in RIGHT[::-1]]
TRUSTED = {"source": "lanes", "conf": 0.9}


def box(x, y, w, h):
    return {"x": x, "y": y, "w": w, "h": h}


def obj(i, label="Person", cx=0.5, by=0.7, ip="not_evaluated", side=None, why=None, **kw):
    o = {"id": "obj_%03d" % i, "label": label, "center_x": cx, "bottom_y": by, "in_path": ip,
         "in_path_reason": why, "path_side": side}
    o.update(kw)
    return o


def snap(objs, status="lane_path_fresh", conf=0.9, t=0.0, total=None):
    return {"clip": {"seconds": t}, "path": {"status": status, "experimental_confidence": conf},
            "objects": objs, "objects_total": len(objs) if total is None else total}


def det(a):
    return a["situation"]["detections_by_position"]


UNRELIABLE = dict(status="fallback_straight_ahead_estimate", conf=0.0)


class SideOfPath(unittest.TestCase):
    def test_outside_left_and_right(self):
        self.assertEqual(occupancy.side_of(box(0.05, 0.60, 0.10, 0.15), CORRIDOR, TRUSTED), "left")
        self.assertEqual(occupancy.side_of(box(0.85, 0.60, 0.10, 0.15), CORRIDOR, TRUSTED), "right")

    def test_none_unless_classified_outside(self):
        self.assertIsNone(occupancy.side_of(box(0.45, 0.65, 0.10, 0.15), CORRIDOR, TRUSTED))     # inside
        self.assertIsNone(occupancy.side_of(box(0.22, 0.65, 0.14, 0.12), CORRIDOR, TRUSTED))     # straddles the edge
        self.assertIsNone(occupancy.side_of(box(0.05, 0.30, 0.10, 0.10), CORRIDOR, TRUSTED))     # farther than the path reaches
        self.assertIsNone(occupancy.side_of(box(0.05, 0.60, 0.10, 0.15), [], TRUSTED))           # no corridor

    def test_untrusted_path_never_gives_a_side(self):
        for path in ({"source": "held", "conf": 0.9}, {"source": "lanes", "conf": 0.5}, {"source": "one-line", "conf": 0.55},
                     {"source": "fallback", "conf": 0.0}, {}):
            self.assertIsNone(occupancy.side_of(box(0.05, 0.60, 0.10, 0.15), CORRIDOR, path), path)

    def test_side_implies_outside_everywhere(self):
        rnd = random.Random(7)
        for _ in range(3000):
            b = box(rnd.random() * 0.9, rnd.random() * 0.8, rnd.random() * 0.3 + 0.01, rnd.random() * 0.3 + 0.01)
            path = {"source": rnd.choice(["lanes", "held", "one-line", "fallback"]), "conf": rnd.random()}
            s = occupancy.side_of(b, CORRIDOR, path)
            if s is not None:
                self.assertEqual(occupancy.classify(b, CORRIDOR, path)["state"], "outside")
                self.assertEqual(path["source"], "lanes")
                self.assertGreaterEqual(path["conf"], occupancy.TRUST_CONF)

    def test_annotate_is_additive(self):
        b = [box(0.05, 0.60, 0.10, 0.15)]
        occupancy.annotate(b, {"corridor": CORRIDOR, "path": TRUSTED})
        self.assertEqual((b[0]["in_path"], b[0]["path_side"]), ("outside", "left"))
        self.assertEqual(set(occupancy.classify(b[0], CORRIDOR, TRUSTED)), {"state", "overlap", "why"})


class Placement(unittest.TestCase):
    def test_three_people_right_of_view_when_path_unreliable(self):
        a = scene.analyze(snap([obj(i, cx=cx, by=0.7) for i, cx in enumerate((0.7, 0.78, 0.86), 1)], **UNRELIABLE))
        self.assertEqual(det(a), [{"detected": "pedestrians", "count": "three", "where": "on the right side of our view", "basis": "camera view"}])
        self.assertNotIn("path", json.dumps(det(a)))
        self.assertNotIn("lane", json.dumps(det(a)))

    def test_three_people_right_of_path_when_path_reliable(self):
        a = scene.analyze(snap([obj(i, cx=0.85, by=0.7, ip="outside", side="right") for i in (1, 2, 3)]))
        self.assertEqual(det(a), [{"detected": "pedestrians", "count": "three", "where": "to the right of our estimated path", "basis": "estimated path"}])

    def test_two_on_path_and_one_left(self):
        a = scene.analyze(snap([obj(1, ip="inside"), obj(2, ip="inside"), obj(3, label="Car", cx=0.1, ip="outside", side="left")]))
        d = {(e["detected"], e["where"]): e["count"] for e in det(a)}
        self.assertEqual(d[("pedestrians", "on our estimated path")], "two")
        self.assertEqual(d[("vehicle", "to the left of our estimated path")], "one")
        self.assertFalse(a["situation"]["nothing_on_estimated_path"])

    def test_five_cars_upper_left_is_coarse(self):
        a = scene.analyze(snap([obj(i, "Car", cx=0.1 + 0.03 * i, by=0.48) for i in range(1, 6)], **UNRELIABLE))
        self.assertEqual(det(a), [{"detected": "vehicles", "count": "several", "where": "in the upper left part of our view", "basis": "camera view"}])

    def test_counts(self):
        for n, word in ((1, "one"), (2, "two"), (3, "three"), (4, "several"), (8, "several"), (9, "many")):
            self.assertEqual(scene._count_word("person", n), word)
        for n, word in ((1, "one"), (2, "a few"), (4, "a few"), (5, "several"), (9, "many")):
            self.assertEqual(scene._count_word("vehicle", n), word)
        self.assertEqual(scene._noun("person", 1), "pedestrian")
        self.assertEqual(scene._noun("person", 2), "pedestrians")

    def test_minimums_flag(self):
        self.assertTrue(scene.analyze(snap([obj(1)], total=9))["situation"]["detections_are_minimums"])
        self.assertFalse(scene.analyze(snap([obj(1)]))["situation"]["detections_are_minimums"])

    def test_unknown_and_animals_stay_individually_itemized(self):
        a = scene.analyze(snap([obj(1, label="dog"), obj(2, label="Car")], **UNRELIABLE))
        self.assertEqual([e["detected"] for e in det(a)], ["vehicle"])


class NeverOverclaims(unittest.TestCase):
    """False on-path and false lane claims are worse than imprecise counts."""

    def test_path_side_ignored_when_path_unreliable(self):
        for kw in (UNRELIABLE, dict(status="lane_path_fresh", conf=0.6), dict(status="lane_path_held_through_a_gap", conf=0.9)):
            a = scene.analyze(snap([obj(1, cx=0.9, ip="outside", side="right")], **kw))
            self.assertEqual(det(a)[0]["basis"], "camera view", kw)
            self.assertNotIn("path", det(a)[0]["where"], kw)

    def test_stale_inside_never_becomes_on_path_when_unreliable(self):
        a = scene.analyze(snap([obj(1, ip="inside")], **UNRELIABLE))
        self.assertEqual(det(a)[0]["basis"], "camera view")
        self.assertNotIn("on our estimated path", json.dumps(a["situation"]["detections_by_position"]))

    def test_side_needs_the_beside_zone(self):
        a = scene.analyze(snap([obj(1, ip="uncertain", side="left", why="straddles the path edge")]))   # inconsistent data
        self.assertEqual(det(a)[0]["where"], "at the edge of our estimated path")
        a = scene.analyze(snap([obj(1, ip="uncertain", side="left", why="farther than the path reaches", cx=0.2, by=0.4)]))
        self.assertEqual(det(a)[0]["basis"], "camera view")

    def test_old_client_without_positions(self):
        s = snap([{"id": "obj_001", "label": "Person", "in_path": "outside", "in_path_reason": "clear of the estimated path"}])
        a = scene.analyze(s)
        self.assertEqual(det(a)[0]["where"], "ahead, with its position in our view unknown")
        for bad in (None, "x", -1, 2, float("nan"), True):
            s["objects"][0]["center_x"] = bad
            self.assertEqual(det(scene.analyze(s))[0]["basis"], "camera view")

    def test_no_distance_words_in_what_the_model_sees(self):
        a = scene.analyze(snap([obj(1, "Car", cx=0.2, by=0.45)] + [obj(2, ip="uncertain", why="farther than the path reaches", cx=0.5, by=0.4)]))
        text = json.dumps(det(a)).lower()
        for w in ("near", "far", "close", "distant", "meter", "feet"):
            self.assertNotIn(w, text)


class Stability(unittest.TestCase):
    def test_boundary_jitter_is_silent(self):
        prev = None
        for t, cx in enumerate((0.37, 0.40, 0.375, 0.41, 0.36, 0.415, 0.39)):
            a = scene.analyze(snap([obj(1, "Car", cx=cx, by=0.7)], **UNRELIABLE, t=float(t)), prev)
            if prev is not None:
                self.assertEqual(a["changes"], [], "step %d cx=%s" % (t, cx))
            prev = a["state"]
            self.assertEqual(det(a)[0]["where"], "on the left side of our view")

    def test_region_does_change_when_clearly_crossed(self):
        a1 = scene.analyze(snap([obj(1, "Car", cx=0.30)], **UNRELIABLE))
        a2 = scene.analyze(snap([obj(1, "Car", cx=0.50, t=1.0)], **UNRELIABLE), a1["state"])
        self.assertEqual(det(a2)[0]["where"], "in the middle of our view")

    def test_unchanged_scene_is_silent(self):
        s = snap([obj(1), obj(2, "Car", cx=0.2)], **UNRELIABLE)
        a1 = scene.analyze(s)
        self.assertEqual(scene.analyze(dict(s, clip={"seconds": 1.0}), a1["state"])["changes"], [])

    def test_first_look(self):
        self.assertTrue(scene.analyze(snap([obj(1)]))["changes"][0].startswith("first look"))

    def test_state_from_before_this_feature_still_works(self):
        old = {"t": 0.0, "reliable": True, "objs": {"obj_001": ["person", "beside", 0, "pedestrian"]}, "truncated": False}
        a = scene.analyze(snap([obj(1, cx=0.9, ip="outside", side="right", t=1.0)], t=1.0), old)
        self.assertFalse([c for c in a["changes"] if c.startswith("now detecting")])
        self.assertIn("grp", a["state"])
        same = scene.analyze(snap([obj(1, cx=0.9, ip="outside", side="right")], t=2.0), a["state"])
        self.assertEqual(same["changes"], [])

    def test_garbage_previous_state_is_ignored(self):
        for junk in ({"objs": {}, "t": 0, "grp": {"x": "y"}, "reliable": True}, {"t": 0, "reliable": True, "objs": {}, "pos": "no", "grp": 5}):
            scene.analyze(snap([obj(1)], t=1.0), junk)


class GroupChanges(unittest.TestCase):
    R = "person|to the right of our estimated path"
    V = "vehicle|on the left side of our view"

    def test_new_group_and_growth(self):
        ch = scene.diff_groups({}, {self.R: 1})
        self.assertEqual(ch, [(2, "now detecting one pedestrian to the right of our estimated path")])
        ch = scene.diff_groups({self.R: 1}, {self.R: 3})
        self.assertEqual(ch, [(2, "pedestrian detections to the right of our estimated path went up from one to three")])

    def test_drops_are_quiet_but_a_vanished_pedestrian_group_is_reported_carefully(self):
        self.assertEqual(scene.diff_groups({self.R: 3}, {self.R: 2}), [])
        gone = scene.diff_groups({self.R: 2}, {})
        self.assertEqual(len(gone), 1)
        self.assertIn("does not mean nobody is there", gone[0][1])

    def test_vehicles_only_report_appearing_and_coarse_growth(self):
        self.assertEqual(scene.diff_groups({self.V: 2}, {self.V: 3}), [])                  # a few -> a few
        self.assertEqual(len(scene.diff_groups({self.V: 3}, {self.V: 6})), 1)              # a few -> several
        self.assertEqual(scene.diff_groups({self.V: 6}, {}), [])

    def test_no_group_message_without_a_position(self):
        a1 = scene.analyze(snap([], t=0.0))
        a2 = scene.analyze(snap([{"id": "p1", "label": "person", "in_path": "outside"}], t=1.0), a1["state"])
        self.assertEqual(a2["changes"], ["new pedestrian beside our estimated path"])
        self.assertEqual(a2["state"]["grp"], {})

    def test_end_to_end_three_people_appear(self):
        a1 = scene.analyze(snap([], t=0.0))
        a2 = scene.analyze(snap([obj(i, cx=0.85, ip="outside", side="right") for i in (1, 2, 3)], t=1.0), a1["state"])
        self.assertIn("now detecting three pedestrians to the right of our estimated path", a2["changes"])

    def test_changes_stay_capped(self):
        a1 = scene.analyze(snap([], t=0.0))
        many = [obj(i, label=l, cx=0.1 + 0.06 * i, by=0.5 + 0.02 * (i % 5)) for i, l in enumerate(["Person", "Car", "Truck", "Bus", "Person", "Car", "Bicycle", "Person", "Car"], 1)]
        a2 = scene.analyze(snap(many, **UNRELIABLE, t=1.0), a1["state"])
        self.assertLessEqual(len(a2["changes"]), scene.MAX_CHANGES)


class Wording(unittest.TestCase):
    def test_blocked_claims(self):
        bad = ["Three pedestrians approaching from the right.", "A vehicle is in the oncoming lane.", "Cars in the opposite lane.",
               "Someone is crossing ahead.", "A pedestrian is coming from the left.", "There is a car far ahead.",
               "Two cars in the distance.", "A car is nearby.", "Pedestrians to the left of our lane.", "A car right of the road."]
        for t in bad:
            self.assertTrue(agent.breaks_position_rules(t, True), t)

    def test_allowed_claims(self):
        ok = ["I detect three pedestrians to the right of our estimated path.", "Several vehicles on the left side of our view.",
              "A pedestrian in the upper right part of our view.", "Watching a pedestrian near the edge of our path.",
              "Lane lines are unsteady, so I can't tell where those cars sit relative to our lane.", "That car is getting closer quickly."]
        for t in ok:
            self.assertFalse(agent.breaks_position_rules(t, True), t)

    def test_path_claims_blocked_when_path_unreliable(self):
        t = "I detect three pedestrians to the right of our estimated path."
        self.assertFalse(agent.breaks_position_rules(t, True))
        self.assertTrue(agent.breaks_position_rules(t, False))
        self.assertFalse(agent.breaks_position_rules("Three pedestrians on the right side of our view.", False))

    def test_rules_survive_a_custom_rulebook(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "rulebook.md").write_text("CUSTOM RULEBOOK")
            with mock.patch.object(agent, "BASE", Path(d)):
                text = agent._instructions()
        self.assertIn("CUSTOM RULEBOOK", text)
        self.assertIn("detections_by_position", text)
        self.assertIn("Never describe movement", text)


class _Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def fake_openai(reply, sent):
    def urlopen(req, timeout=0):
        sent.append(json.loads(req.data))
        body = {"output": [{"type": "message", "content": [{"type": "output_text", "text": json.dumps(reply)}]}]}
        return _Resp(json.dumps(body).encode())
    return urlopen


class EndToEnd(unittest.TestCase):
    def run_agent(self, reply, objs, **kw):
        sent = []
        with mock.patch.dict("os.environ", {"OPENAI_API_KEY": "test"}), \
                mock.patch("urllib.request.urlopen", fake_openai(reply, sent)):
            out = agent.interpret({"snapshot": snap(objs, **kw), "recent": [], "trigger": "first_look"})
        return out, sent[0]

    def test_movement_claim_is_dropped_and_clean_line_passes(self):
        objs = [obj(i, cx=0.85, ip="outside", side="right") for i in (1, 2, 3)]
        out, _ = self.run_agent({"speak": True, "text": "Three pedestrians approaching from the right."}, objs)
        self.assertFalse(out["speak"])
        out, _ = self.run_agent({"speak": True, "text": "I detect three pedestrians to the right of our estimated path."}, objs)
        self.assertTrue(out["speak"])

    def test_path_claim_dropped_when_path_unreliable(self):
        objs = [obj(1, cx=0.85)]
        out, _ = self.run_agent({"speak": True, "text": "A pedestrian is to the right of our estimated path."}, objs, **UNRELIABLE)
        self.assertFalse(out["speak"])

    def test_model_never_sees_far_ahead(self):
        objs = [obj(1, ip="uncertain", why="farther than the path reaches", cx=0.5, by=0.4)]
        _, body = self.run_agent({"speak": False, "text": ""}, objs)
        self.assertNotIn("far ahead", body["input"])
        self.assertIn("ahead, beyond where our path estimate reaches", body["input"])
        self.assertIn("detections_by_position", body["input"])


if __name__ == "__main__":
    unittest.main()
