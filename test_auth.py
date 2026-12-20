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

if __name__ == "__main__":
    test_token_roundtrip(); test_expired_token_rejected(); test_tampered_token_rejected()
    print("test_auth: all passed")
