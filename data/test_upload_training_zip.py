#!/usr/bin/env python3
"""Tests for upload_training_zip.py with a fake S3 client (no network)."""

import hashlib
import io
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import upload_training_zip as up


class FakeClientError(Exception):
    def __init__(self, code):
        self.response = {"Error": {"Code": code}}


class FakeS3:
    def __init__(self, existing=None):
        self.objects = dict(existing or {})
        self.puts = []

    def head_object(self, Bucket, Key):
        if Key not in self.objects:
            raise FakeClientError("404")
        body, metadata = self.objects[Key]
        return {"ContentLength": len(body), "Metadata": metadata}

    def put_object(self, Bucket, Key, Body, ContentType, Metadata,
                   IfNoneMatch):
        assert IfNoneMatch == "*"
        if Key in self.objects:
            raise FakeClientError("PreconditionFailed")
        self.objects[Key] = (Body.read(), Metadata)
        self.puts.append(Key)
        return {}

    def get_object(self, Bucket, Key):
        return {"Body": io.BytesIO(self.objects[Key][0])}


# upload_create_only imports ClientError from botocore; substitute the fake
# so these tests run without boto3 installed.
import types
botocore = types.ModuleType("botocore")
exceptions = types.ModuleType("botocore.exceptions")
exceptions.ClientError = FakeClientError
botocore.exceptions = exceptions
sys.modules.setdefault("botocore", botocore)
sys.modules.setdefault("botocore.exceptions", exceptions)


def make_zip(tmp, content=b"zip-bytes"):
    path = Path(tmp) / "tread_test.zip"
    path.write_bytes(content)
    return path, hashlib.sha256(content).hexdigest(), len(content)


def test_filename_validation():
    assert up.validate_filename("tread_first5_v2.zip")
    for bad in ("../x.zip", "a/b.zip", "x.tar", ".zip", "a..zip", "x y.zip"):
        try:
            up.validate_filename(bad)
        except up.UploadError:
            pass
        else:
            raise AssertionError(f"accepted bad filename {bad!r}")


def test_pick_asset():
    release = {"assets": [{"name": "a.zip"}, {"name": "b.zip"}]}
    assert up.pick_asset(release, "b.zip")["name"] == "b.zip"
    for bad in ({"assets": []},
                {"assets": [{"name": "a.zip"}, {"name": "a.zip"}]}):
        try:
            up.pick_asset(bad, "a.zip")
        except up.UploadError:
            pass
        else:
            raise AssertionError("pick_asset should have refused")


def test_upload_and_verify():
    with tempfile.TemporaryDirectory() as tmp:
        path, sha, size = make_zip(tmp)
        client = FakeS3()
        up.upload_create_only(client, "tread-data", "datasets/tread_test.zip",
                              path, sha, size)
        assert client.puts == ["datasets/tread_test.zip"]


def test_never_overwrites():
    with tempfile.TemporaryDirectory() as tmp:
        path, sha, size = make_zip(tmp)
        client = FakeS3({"datasets/tread_test.zip": (b"old", {})})
        try:
            up.upload_create_only(client, "tread-data",
                                  "datasets/tread_test.zip", path, sha, size)
        except up.UploadError as exc:
            assert "already exists" in str(exc)
        else:
            raise AssertionError("overwrote an existing object")
        assert client.objects["datasets/tread_test.zip"][0] == b"old"


def test_readback_mismatch_fails():
    with tempfile.TemporaryDirectory() as tmp:
        path, sha, size = make_zip(tmp)

        class CorruptingS3(FakeS3):
            def put_object(self, **kwargs):
                kwargs["Body"] = io.BytesIO(b"corrupted!")
                return super().put_object(**kwargs)

        try:
            up.upload_create_only(CorruptingS3(), "tread-data",
                                  "datasets/tread_test.zip", path, sha, size)
        except up.UploadError as exc:
            assert "verify failed" in str(exc)
        else:
            raise AssertionError("corrupted upload passed verification")


if __name__ == "__main__":
    for name, fn in sorted(globals().items()):
        if name.startswith("test_"):
            fn()
            print(f"ok {name}")
    print("all passed")
