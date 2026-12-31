"""The documents say what the code does: every page they name is there, the prices are the real ones, and every setting is listed."""
import re
from pathlib import Path

import waiting

HERE = Path(__file__).resolve().parent
read = lambda p: (HERE / p).read_text(encoding="utf-8")
docs = {n: read("ReadMe/" + n) for n in ("Treadrive.md", "Campaigns.md", "Plus.md", "BaYou.md", "ReadMeFirst", "ReadMeToo")}

for name, text in docs.items():
    for f in re.findall(r"`([\w/]+\.(?:py|js|html|json))`", text):
        assert (HERE / f).exists(), "%s names %s, which is not there" % (name, f)
    for f in re.findall(r"\]\((?!http)([\w./]+)\)", text):
        assert (HERE / "ReadMe" / f).exists(), "%s links to %s" % (name, f)
for f in re.findall(r"ReadMe/\S+", read("TreadNotePad")):
    assert (HERE / f).exists(), f
assert "tread-6jrz" not in read("TreadNotePad") + "".join(docs.values())

assert all("$%d" % v in docs["Campaigns.md"] for p in waiting.PLANS.values() for v in p.values())
plus = read("plus.html")
assert all(x in docs["Plus.md"] and x in plus for x in ("$1.99", "$12.99")) and "Coming soon" in plus, "Plus is on hold in the documents: is it on the page?"

code = "\n".join(p.read_text(encoding="utf-8") for p in HERE.glob("*.py") if not p.name.startswith("test_")) + "\n".join(p.read_text(encoding="utf-8") for p in (HERE / "feeds").glob("*.py"))
keys = {k for k in re.findall(r"environ(?:\.get\(|\[)\"([A-Z_]+)\"", code) if re.search(r"_KEY$|_SECRET$|_PASSWORD$|DATABASE_URL|_ACCOUNT$", k)}
assert keys and not [k for k in keys if "`%s`" % k not in docs["Treadrive.md"]], "a setting is missing in Treadrive.md: %s" % [k for k in keys if "`%s`" % k not in docs["Treadrive.md"]]
for n in ("pay", "sent", "live", "change", "no"):
    assert "`%s`" % n in docs["Campaigns.md"] and re.search("['\"]%s['\"]" % n, read("waiting.py")), n
print("docs: ok")
