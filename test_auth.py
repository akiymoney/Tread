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
    assert c.post("/api/agent", json={}).status_code != 401
    assert c.get("/api/jobs/" + "0" * 32).status_code == 404
    assert c.post("/api/login", json={"password": "wrong"}).status_code == 401
    r = c.post("/api/login", json={"password": os.environ["TREAD_PASSWORD"]})
    assert r.status_code == 200
    sc = r.headers.get("set-cookie", "").lower()
    assert "httponly" in sc and "secure" in sc and "samesite=lax" in sc
    assert c.get("/api/auth").json()["authenticated"] is True
    assert c.get("/api/jobs/" + "0" * 32).status_code == 404  # past the gate, unknown job

def test_bayou_x_is_open_but_the_models_are_not():
    from fastapi.testclient import TestClient
    import bayou_x
    c = TestClient(main.app, base_url="https://test")
    page = c.get("/admin")
    assert page.status_code == 200 and "BXDriver" in page.text
    assert c.get("/api/x/model/lx").status_code == 401 
    assert c.post("/api/x/look", content=b"x").status_code == 401
    c.cookies.set("tread_session", main._sign(int(time.time()) + 3600))
    assert c.get("/api/x/model/yolo").status_code == 404
    keep, bayou_x.model = bayou_x.model, lambda which: (__file__, which)
    r = c.get("/api/x/model/lx"); bayou_x.model = keep
    assert r.status_code == 200 and r.headers["x-model"] == "lx" and "private" in r.headers["cache-control"]
    assert c.post("/api/x/look", content=b"not a picture").status_code == 400
    assert c.post("/api/x/look", content=b"x" * 600000).status_code == 413
    keep, main.PASSWORD = main.PASSWORD, ""
    assert c.get("/api/x/model/lx").status_code == 503                 # no password set: never hand a model out
    main.PASSWORD = keep


def test_login_rate_limit():
    from fastapi.testclient import TestClient
    c = TestClient(main.app, base_url="https://test")
    codes = [c.post("/api/login", json={"password": "wrong"}).status_code for _ in range(7)]
    assert 429 in codes, codes

if __name__ == "__main__":
    test_token_roundtrip(); test_expired_token_rejected(); test_tampered_token_rejected()
    test_endpoints(); test_login_rate_limit()
    print("test_auth: all passed")
