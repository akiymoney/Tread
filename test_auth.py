"""Auth unit tests: session token signing/validation and the open-when-unset boundary."""
import os, time
os.environ.setdefault("TREAD_PASSWORD", "test-password")
os.environ.setdefault("TREAD_SECRET", "test-secret")
import main

def test_token_roundtrip():
    assert main._valid(main._sign(int(time.time()) + 3600))

def test_expired_token_rejected():
    assert not main._valid(main._sign(int(time.time()) - 10))

def test_tampered_token_rejected():
    tok = main._sign(int(time.time()) + 3600)
    assert not main._valid(tok[:-1] + ("0" if tok[-1] != "0" else "1"))
    assert not main._valid("garbage")
    assert not main._valid("")

def test_endpoints():
    from fastapi.testclient import TestClient
    c = TestClient(main.app, base_url="https://test")
    assert c.get("/api/auth").json() == {"required": False, "authenticated": True}  # password gate removed by owner decision 2026-12-20
    r = c.get("/api/models"); assert r.json() == {"running": []} and r.headers["cache-control"] == "no-store"  # nothing loaded in a test, so nothing listed
    assert c.post("/api/upload").status_code != 401  # gate removed: reaches handler validation
    assert c.post("/api/agent", json={}).status_code in (404, 405) and c.post("/api/journey/heartbeat", json={}).status_code in (404, 405)   # the old narrator and its trip memory are gone
    assert c.get("/api/stills").json() == {"on": False} and c.post("/api/stills", content=b"x").status_code == 503   # teaching pictures: off without the storage settings
    assert c.post("/api/stills", content=b"x" * 1_700_000).status_code == 413
    assert all(c.get("/api/jobs/" + "0" * 32 + p).status_code == 401 for p in ("", "/result", "/video")), "a clip of a drive is not for everybody"
    assert c.post("/api/login", json={"password": "wrong"}).status_code == 401
    r = c.post("/api/login", json={"password": os.environ["TREAD_PASSWORD"]})
    assert r.status_code == 200
    sc = r.headers.get("set-cookie", "").lower()
    assert "httponly" in sc and "secure" in sc and "samesite=lax" in sc
    assert c.get("/api/auth").json()["authenticated"] is True
    assert c.get("/api/jobs/" + "0" * 32).status_code == 404  # past the gate, unknown job

def test_sponsor_accounts():
    from fastapi.testclient import TestClient
    import accounts
    c = TestClient(main.app, base_url="https://test"); ours = {"origin": accounts.ORIGINS[0]}
    old = c.get("/advertise", follow_redirects=False); assert old.status_code == 301 and old.headers["location"] == "/campaigns"
    page = c.get("/campaigns"); assert page.status_code == 200 and 'data-view="about"' in page.text and "no-store" in page.headers["cache-control"]
    assert c.get("/api/campaigns/me").status_code == 401
    assert c.post("/api/campaigns/open/start", json={}).status_code == 403     # not our page
    assert c.post("/api/campaigns/open/start", json={}, headers={"origin": "https://evil.example"}).status_code == 403
    r = c.post("/api/campaigns/open/start", json={}, headers=ours); assert r.status_code == 200 and r.json()["rpId"] == "treadrive.com" and r.headers["cache-control"] == "no-store"
    assert c.post("/api/campaigns/open", json={}, headers=ours).status_code == 400 and c.post("/api/campaigns/open", content=b"[", headers=ours).status_code == 400
    assert c.post("/api/campaigns/join/start", json={"name": "", "email": ""}, headers=ours).status_code == 400
    assert c.post("/api/campaigns/join", content=b"x" * 14000, headers=ours).status_code == 413
    assert "window.Fit" in page.text and "<!--FIT-->" not in page.text and "window.Fit" in c.get("/admin/sponsors").text and "window.Fit" in c.get("/admin/waiting").text
    assert c.post("/api/campaigns/send", json={}, headers=ours).status_code == 401 and c.post("/api/campaigns/leave", json={}, headers=ours).status_code == 401 and c.post("/api/campaigns/pay", json={}, headers=ours).status_code == 401
    assert c.post("/api/campaigns/link", json={"email": "a@b.co"}, headers=ours).status_code == 503                # no email settings in a test: said plainly
    assert TestClient(main.app, base_url="https://test").get("/api/admin/people").status_code == 401 and TestClient(main.app, base_url="https://test").post("/api/admin/people", json={}).status_code == 401
    assert TestClient(main.app, base_url="https://test").get("/api/admin/waiting").status_code == 401 and TestClient(main.app, base_url="https://test").post("/api/admin/waiting", json={}).status_code == 401   # the line is his alone
    for name in ("share.jpg", "share-campaigns.jpg"):                          # the picture a link shows
        got = c.get("/app/" + name); assert got.status_code == 200 and got.headers["content-type"] == "image/jpeg" and got.content[:2] == b"\xff\xd8"
    assert "/app/share-campaigns.jpg" in page.text and "/app/share.jpg" in c.get("/").text
    c.cookies.set(accounts.COOKIE, accounts.note(main.SECRET, {"id": "0" * 32, "round": 1}))
    assert 'data-view="wait"' in c.get("/campaigns").text                      # logged in: their own page, not the sales page
    out = c.post("/api/campaigns/out", json={}, headers=ours); assert out.status_code == 200 and accounts.COOKIE + '=""' in out.headers["set-cookie"] and "HttpOnly" in out.headers["set-cookie"]
    assert not main._valid(accounts.note(main.SECRET, {"id": "0" * 32, "round": 1})) and accounts.read(main.SECRET, main._sign(int(time.time()) + 3600)) is None   # a sponsor is never the owner, nor the other way round


def test_bayou_x_is_open_but_the_server_look_is_not():
    from fastapi.testclient import TestClient
    import bayou_x
    c = TestClient(main.app, base_url="https://test")
    page = c.get("/admin/toy")
    assert page.status_code == 200 and "BXDriver" in page.text
    man = c.get("/app/manifest.json"); assert man.status_code == 200 and man.headers["content-type"].startswith("application/manifest+json")
    assert all(c.get(i["src"]).content[:4] == b"\x89PNG" for i in man.json()["icons"]) and c.get("/app/other.png").status_code == 404
    down = c.get("/download"); assert down.status_code == 200 and 'rel="manifest"' in down.text and "TreadApp" in down.text and "<!--SCRIPT-->" not in down.text
    old = c.get("/get", follow_redirects=False); assert old.status_code == 307 and old.headers["location"] == "/download"
    home = c.get("/admin"); assert home.status_code == 200 and "BXDriver" not in home.text and 'href="/admin/toy"' in home.text
    old = c.get("/admin?detect", follow_redirects=False); assert old.status_code == 307 and old.headers["location"] == "/admin/toy?detect"
    assert c.get("/api/x/model/lx").status_code == 404                 # that door is gone
    assert c.post("/api/x/look", content=b"x").status_code == 401
    c.cookies.set("tread_session", main._sign(int(time.time()) + 3600))
    assert c.post("/api/x/look", content=b"not a picture").status_code == 400
    assert c.post("/api/x/look", content=b"x" * 600000).status_code == 413


def test_light_is_for_every_phone():
    from fastapi.testclient import TestClient
    import bayou_light
    c = TestClient(main.app, base_url="https://test"); keep = bayou_light.file
    bayou_light.file = lambda: (__file__, "BaYou Light V1", 0.45, "a" * 64)
    try:
        r = c.get("/api/light"); assert r.status_code == 200 and r.headers["x-model"] == "BaYou-Light-V1" and r.headers["x-least"] == "0.45"   # no sign-in
        assert c.get("/api/light", headers={"If-None-Match": r.headers["etag"]}).status_code == 304, "a phone that has it does not fetch it again"
        def gone(): raise bayou_light.ModelError("model_not_found", "x")
        bayou_light.file = gone; assert c.get("/api/light").status_code == 424
    finally: bayou_light.file = keep


def test_login_rate_limit():
    from fastapi.testclient import TestClient
    c = TestClient(main.app, base_url="https://test")
    codes = [c.post("/api/login", json={"password": "wrong"}).status_code for _ in range(7)]
    assert 429 in codes, codes

if __name__ == "__main__":
    test_token_roundtrip(); test_expired_token_rejected(); test_tampered_token_rejected()
    test_endpoints(); test_bayou_x_is_open_but_the_server_look_is_not(); test_light_is_for_every_phone(); test_sponsor_accounts(); test_login_rate_limit()
    print("test_auth: all passed")
