"""BaYou names agree everywhere: bayou.json, classes.json, schema.sql. No database, no downloads."""
import json, os, re
here = os.path.dirname(os.path.abspath(__file__))
read = lambda n: open(os.path.join(here, n), encoding="utf-8").read()
b, c, sql = json.loads(read("bayou.json")), json.loads(read("classes.json")), read("schema.sql")

# one naming pattern everywhere: BaYou-<department>-V<number>
for d in b["departments"]:
    assert d["name"] == "BaYou-" + d["code"] and re.fullmatch(re.escape(d.get("next_name", d["name"])) + r"-V[1-9]\d*", d["next"]), d["name"]
for m in b["models"]:                                       # Lx v1 to v3 came before the pattern and keep their names
    assert m["name"] in ("BaYou Lx v1", "BaYou Lx v2", "BaYou Lx v3") or re.fullmatch(r"BaYou-(Lx|Cx|Px|Rx|Sx|LLx)-V[1-9]\d*", m["name"]), m["name"]
guide = open(os.path.join(here, "..", "ReadMe", "BaYou.md"), encoding="utf-8").read()
for d in b["departments"]:
    assert d["name"] in guide, d["name"]

official = {d["id"] for d in b["departments"]}
assert official == {"cx", "px", "lx", "rx", "sx", "llx"}, official
allowed = official | set(b["reserved"])
assert set(c["departments"]) == allowed
assert c["department_names"] == {d["id"]: d["name"] for d in b["departments"]}
in_sql = re.search(r"department IN.*?\n\s*\((.*?)\)\)", sql, re.S).group(1)
assert set(re.findall(r"'(\w+)'", in_sql)) == allowed
types = set(re.findall(r"'(\w+)'", re.search(r"label_type IN \((.*?)\)", sql).group(1)))

ids = [k["id"] for k in c["classes"]]
assert len(ids) == len(set(ids)), "a class id is repeated"
for k in c["classes"]:
    assert k["department"] in allowed and k["label_type"] in types, k["id"]
    assert ("group" in k) == (k["department"] == "sx"), k["id"]
assert official <= {k["department"] for k in c["classes"]}, "a department has no classes"

exams = {e["id"]: e for e in b["exams"]}
for e in exams.values():
    assert len(set(e["images"])) == e["photos"]
notes = read("TRAINING_NOTES.md").split("## The exam")[0]
for m in b["models"]:
    assert m["department"] in official and m["exam"] in exams and re.fullmatch(r"[0-9a-f]{64}", m["sha256"]), m["name"]
for image in exams["bayou_exam_20"]["images"]:
    assert not re.search(r"\b" + image[3:] + r"\b", notes), image + " is listed as a training photo"
print("ok BaYou names:", len(official), "departments,", len(ids), "classes,", len(b["models"]), "models")
