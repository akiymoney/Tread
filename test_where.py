"""Camera-view placement tests (detection reset Phase 1: no lane/path claims).
Run with: python -m unittest test_where -v. Deterministic: no network, no model."""
import io, json, tempfile, unittest
from pathlib import Path
from unittest import mock
import agent, scene

def obj(i, label="Person", cx=0.5, by=0.7, **kw):
    o = {"id": "obj_%03d" % i, "label": label, "center_x": cx, "bottom_y": by}
    o.update(kw); return o

def snap(objs, t=0.0, total=None):
    return {"clip": {"seconds": t}, "objects": objs,
            "objects_total": len(objs) if total is None else total}

def det(a): return a["situation"]["detections_by_position"]

class Placement(unittest.TestCase):
    def test_three_people_right_of_view(self):
        a = scene.analyze(snap([obj(i, cx=cx) for i, cx in enumerate((0.7, 0.78, 0.86), 1)]))
        self.assertEqual(det(a), [{"detected": "pedestrians", "count": "three",
                                   "where": "on the right side of our view", "basis": "camera view"}])
        self.assertNotIn("path", json.dumps(a["situation"]))
        self.assertNotIn("lane", json.dumps(a["situation"]))

    def test_stale_lane_fields_are_ignored(self):
        # old clients/files may still carry in_path/path_side/path: never used
        s = snap([obj(1, cx=0.9, in_path="inside", path_side="right")])
        s["path"] = {"status": "lane_path_fresh", "experimental_confidence": 0.99}
        a = scene.analyze(s)
        self.assertEqual(det(a)[0]["basis"], "camera view")
        self.assertNotIn("path", json.dumps(a["situation"]))

    def test_five_cars_upper_left_is_coarse(self):
        a = scene.analyze(snap([obj(i, "Car", cx=0.1 + 0.03 * i, by=0.48) for i in range(1, 6)]))
        self.assertEqual(det(a), [{"detected": "vehicles", "count": "several",
                                   "where": "in the upper left part of our view", "basis": "camera view"}])

    def test_counts(self):
        for n, word in ((1, "one"), (2, "two"), (3, "three"), (4, "several"), (8, "several"), (9, "many")):
            self.assertEqual(scene._count_word("person", n), word)
        for n, word in ((1, "one"), (2, "a few"), (4, "a few"), (5, "several"), (9, "many")):
            self.assertEqual(scene._count_word("vehicle", n), word)

    def test_minimums_flag(self):
        self.assertTrue(scene.analyze(snap([obj(1)], total=9))["situation"]["detections_are_minimums"])
        self.assertFalse(scene.analyze(snap([obj(1)]))["situation"]["detections_are_minimums"])

    def test_old_client_without_positions(self):
        a = scene.analyze(snap([{"id": "obj_001", "label": "Person"}]))
        self.assertEqual(det(a)[0]["where"], "ahead, with its position in our view unknown")

class Stability(unittest.TestCase):
    def test_boundary_jitter_is_silent(self):
        prev = None
        for t, cx in enumerate((0.37, 0.40, 0.375, 0.41, 0.36, 0.415, 0.39)):
            a = scene.analyze(snap([obj(1, "Car", cx=cx)], t=float(t)), prev)
            if prev is not None: self.assertEqual(a["changes"], [])
            prev = a["state"]
            self.assertEqual(det(a)[0]["where"], "on the left side of our view")

    def test_unchanged_scene_is_silent(self):
        s = snap([obj(1), obj(2, "Car", cx=0.2)])
        a1 = scene.analyze(s)
        self.assertEqual(scene.analyze(dict(s, clip={"seconds": 1.0}), a1["state"])["changes"], [])

    def test_garbage_previous_state_is_ignored(self):
        for junk in ({"objs": {}, "t": 0, "grp": {"x": "y"}}, {"t": 0, "objs": {}, "pos": "no", "grp": 5}, None, "x"):
            scene.analyze(snap([obj(1)], t=1.0), junk)

class GroupChanges(unittest.TestCase):
    R = "person|on the right side of our view"
    def test_new_group_and_growth(self):
        self.assertEqual(scene.diff_groups({}, {self.R: 1}),
                         [(2, "now detecting one pedestrian on the right side of our view")])
        self.assertEqual(scene.diff_groups({self.R: 1}, {self.R: 3}),
                         [(2, "pedestrian detections on the right side of our view went up from one to three")])
    def test_drops_quiet_vanished_pedestrian_careful(self):
        self.assertEqual(scene.diff_groups({self.R: 3}, {self.R: 2}), [])
        gone = scene.diff_groups({self.R: 2}, {})
        self.assertIn("does not mean nobody is there", gone[0][1])
    def test_end_to_end_three_people_appear(self):
        a1 = scene.analyze(snap([], t=0.0))
        a2 = scene.analyze(snap([obj(i, cx=0.85) for i in (1, 2, 3)], t=1.0), a1["state"])
        self.assertIn("now detecting three pedestrians on the right side of our view", a2["changes"])

class Wording(unittest.TestCase):
    def test_blocked_claims(self):
        bad = ["Three pedestrians approaching from the right.", "A vehicle is in the oncoming lane.",
               "Someone is crossing ahead.", "There is a car far ahead.", "A car is nearby.",
               "Pedestrians to the left of our lane.", "A car on our path.",
               "Nothing on our estimated path.", "Lane lines are unsteady.", "Cars across several lanes"]
        for t in bad: self.assertTrue(agent.breaks_position_rules(t), t)
    def test_allowed_claims(self):
        ok = ["Several vehicles on the left side of our view.",
              "A pedestrian in the upper right part of our view.",
              "That car is getting closer quickly.",
              "I detect three pedestrians on the right side of our view.", "Our next turn is onto Park Lane"]
        for t in ok: self.assertFalse(agent.breaks_position_rules(t), t)
    def test_rules_survive_a_custom_rulebook(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "rulebook.md").write_text("CUSTOM RULEBOOK")
            with mock.patch.object(agent, "BASE", Path(d)):
                text = agent._instructions()
        self.assertIn("CUSTOM RULEBOOK", text)
        self.assertIn("detections_by_position", text)
        self.assertIn("Never describe movement", text)

class _Resp(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): return False

def fake_openai(reply, sent):
    def urlopen(req, timeout=0):
        sent.append(json.loads(req.data))
        body = {"output": [{"type": "message", "content": [{"type": "output_text", "text": json.dumps(reply)}]}]}
        return _Resp(json.dumps(body).encode())
    return urlopen

class EndToEnd(unittest.TestCase):
    def run_agent(self, reply, objs):
        sent = []
        with mock.patch.dict("os.environ", {"OPENAI_API_KEY": "test"}), \
                mock.patch("urllib.request.urlopen", fake_openai(reply, sent)):
            out = agent.interpret({"snapshot": snap(objs), "recent": [], "trigger": "first_look"})
        return out, sent[0]
    def test_movement_and_lane_claims_dropped_clean_line_passes(self):
        objs = [obj(i, cx=0.85) for i in (1, 2, 3)]
        out, _ = self.run_agent({"speak": True, "text": "Three pedestrians approaching from the right."}, objs)
        self.assertFalse(out["speak"])
        out, _ = self.run_agent({"speak": True, "text": "Three pedestrians to the right of our estimated path."}, objs)
        self.assertFalse(out["speak"])
        out, body = self.run_agent({"speak": True, "text": "I detect three pedestrians on the right side of our view."}, objs)
        self.assertTrue(out["speak"])
        self.assertIn("detections_by_position", body["input"])
        self.assertNotIn("estimated path", body["input"])

if __name__ == "__main__":
    unittest.main()
