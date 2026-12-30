"""The home screen version: every file it names exists, has the size it claims, and is offered in the page."""
import base64
import json
import pathlib
import struct

HERE = pathlib.Path(__file__).parent
m = json.loads((HERE / "app/manifest.json").read_text(encoding="utf-8"))
main = (HERE / "main.py").read_text(encoding="utf-8")
page = (HERE / "index.html").read_text(encoding="utf-8")
ui = (HERE / "mapui.js").read_text(encoding="utf-8")


def size(name):
    b = base64.b64decode((HERE / "app" / (name + ".b64")).read_text())
    assert b[:8] == b"\x89PNG\r\n\x1a\n", name
    return struct.unpack(">II", b[16:24])


assert m["start_url"] == m["scope"] == m["id"] == "/" and m["display"] == "standalone" and m["name"] == "Treadrive"
assert {i["purpose"] for i in m["icons"]} == {"any", "maskable"}
for i in m["icons"]:
    n = i["src"].rsplit("/", 1)[1].split("?")[0]
    assert i["src"].startswith("/app/" + n + "?v=") and "%dx%d" % size(n) == i["sizes"] and '"%s"' % n in main, n
mask = {int(i["sizes"].split("x")[0]): i["src"] for i in m["icons"] if i["purpose"] == "maskable"}
assert sorted(mask) == [299, 512] and "icon-open" in mask[512], "Chrome takes the smallest one that is big enough: 83 dp for the home screen, 128 dp for its opening screen"
for d in (2.4375, 2.625, 3, 3.5):
    assert 83 * d <= 299 < 128 * d, d
for n in (48, 180):
    assert size("icon-%d.png" % n) == (n, n) and "/app/icon-%d.png" % n in page and '"icon-%d.png"' % n in main
assert 'rel="manifest" href="/app/manifest.json"' in page and '@app.get("/app/{name}")' in main
js = (HERE / "install.js").read_text(encoding="utf-8")
get = (HERE / "getapp.js").read_text(encoding="utf-8")
assert "beforeinstallprompt" in get and "Add to Home Screen" in get and "navigator.standalone===true" in get and "fetch(" not in js + get
down = (HERE / "download.html").read_text(encoding="utf-8")
assert down.count("<button") == 2 and ">Download<" in down and ">Share<" in down and "<!--SCRIPT-->" in down and "og:image" in down, "two pills, no manual"
assert m["related_applications"][0]["url"].endswith("/app/manifest.json") and "prefer_related_applications" not in m
assert '<b>Treadrive App</b>' in ui and ui.index('id="nvtell"') < ui.index('<details id="nvmore">') < ui.index('OpenStreetMap contributors') and 'id="nvadd">Download<' in ui and 'id="nvshare">Share<' in ui and '_read("getapp.js"), _read("install.js")' in main
print("home screen: ok")
