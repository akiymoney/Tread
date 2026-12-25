#!/usr/bin/env python3
"""Upload one training zip to the private R2 bucket, create-only.

The zip reaches this script one of two ways:

* ``--file PATH`` — a local file (for a machine that already has the zip
  and the R2 credentials in its environment), or
* ``--staging-repo OWNER/REPO --release-tag TAG`` — download the named
  asset from a release in a *private* staging repository, using the
  ``STAGING_GH_TOKEN`` environment variable. This is how the manually
  triggered GitHub Action receives the zip: ``workflow_dispatch`` has no
  file-upload input, and this repository is public, so a release asset or
  a presigned URL here would be visible to anyone.

Safety properties:

* Credentials come only from environment variables and are never printed.
* The destination key is ``datasets/<filename>`` in bucket ``tread-data``
  (override with ``R2_BUCKET``). The filename must be a plain ``.zip``
  basename — no directories, no traversal.
* The upload is a conditional ``PutObject`` with ``If-None-Match: *``,
  which R2 evaluates atomically: an existing object is never overwritten,
  even by a concurrent run. A pre-flight ``HeadObject`` gives a clearer
  error in the common case.
* After uploading, the object is read back and its size and SHA-256 are
  verified against the local file before success is reported.
* ``--expected-sha256`` is required for the staging path and checked
  before anything is uploaded.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import urllib.request
from pathlib import Path

FILENAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*\.zip$")
REPO_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
TAG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]*$")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
MAX_BYTES = 2 * 1024 * 1024 * 1024  # GitHub release-asset limit


class UploadError(Exception):
    pass


def validate_filename(filename: str) -> str:
    if not FILENAME_RE.match(filename) or ".." in filename:
        raise UploadError(
            f"filename must be a plain .zip basename, got {filename!r}")
    return filename


def sha256_of(path: Path) -> tuple[str, int]:
    digest = hashlib.sha256()
    size = 0
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
            size += len(chunk)
    return digest.hexdigest(), size


def pick_asset(release: dict, filename: str) -> dict:
    """Return the release asset named exactly ``filename``."""
    matches = [a for a in release.get("assets", [])
               if a.get("name") == filename]
    if not matches:
        names = [a.get("name") for a in release.get("assets", [])]
        raise UploadError(
            f"no asset named {filename!r} in release; assets: {names}")
    if len(matches) > 1:
        raise UploadError(f"multiple assets named {filename!r}; refusing")
    return matches[0]


def download_staging_asset(repo: str, tag: str, filename: str,
                           dest: Path) -> None:
    if not REPO_RE.match(repo):
        raise UploadError(f"staging repo must be OWNER/REPO, got {repo!r}")
    if not TAG_RE.match(tag) or ".." in tag:
        raise UploadError(f"bad release tag {tag!r}")
    token = os.environ.get("STAGING_GH_TOKEN", "")
    if not token:
        raise UploadError("STAGING_GH_TOKEN is not set")
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "tread-r2-upload",
    }
    api = f"https://api.github.com/repos/{repo}/releases/tags/{tag}"
    request = urllib.request.Request(api, headers=headers)
    with urllib.request.urlopen(request) as response:
        release = json.load(response)
    asset = pick_asset(release, filename)
    if asset.get("size", 0) > MAX_BYTES:
        raise UploadError("staging asset exceeds the 2 GiB limit")
    download_headers = dict(headers, Accept="application/octet-stream")
    request = urllib.request.Request(asset["url"], headers=download_headers)
    size = 0
    with urllib.request.urlopen(request) as response, dest.open("wb") as out:
        for chunk in iter(lambda: response.read(1024 * 1024), b""):
            size += len(chunk)
            if size > MAX_BYTES:
                raise UploadError("download exceeded the 2 GiB limit")
            out.write(chunk)


def r2_client():
    try:
        import boto3
    except ImportError as exc:
        raise UploadError("boto3 is required (pip install boto3)") from exc
    missing = [name for name in
               ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY")
               if not os.environ.get(name)]
    if missing:
        raise UploadError(f"missing environment variables: {', '.join(missing)}")
    return boto3.client(
        "s3",
        endpoint_url=(
            f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com"),
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
    )


def upload_create_only(client, bucket: str, key: str, path: Path,
                       sha256: str, size: int) -> None:
    """Conditional create-only upload, then read-back verification."""
    from botocore.exceptions import ClientError

    try:
        head = client.head_object(Bucket=bucket, Key=key)
    except ClientError as exc:
        if exc.response["Error"]["Code"] not in ("404", "NoSuchKey",
                                                  "NotFound"):
            raise UploadError(f"head failed: {exc}") from exc
    else:
        raise UploadError(
            f"s3://{bucket}/{key} already exists "
            f"({head.get('ContentLength')} bytes); never overwriting. "
            "Use a new filename.")

    with path.open("rb") as body:
        try:
            client.put_object(
                Bucket=bucket, Key=key, Body=body,
                ContentType="application/zip",
                Metadata={"sha256": sha256},
                IfNoneMatch="*",
            )
        except ClientError as exc:
            if exc.response["Error"]["Code"] in (
                    "PreconditionFailed", "412"):
                raise UploadError(
                    f"s3://{bucket}/{key} already exists; "
                    "never overwriting. Use a new filename.") from exc
            raise UploadError(f"upload failed: {exc}") from exc

    head = client.head_object(Bucket=bucket, Key=key)
    if head.get("ContentLength") != size:
        raise UploadError(
            f"verify failed: stored size {head.get('ContentLength')} "
            f"!= local size {size}")
    if head.get("Metadata", {}).get("sha256") != sha256:
        raise UploadError("verify failed: stored sha256 metadata mismatch")
    digest = hashlib.sha256()
    stored = client.get_object(Bucket=bucket, Key=key)["Body"]
    for chunk in iter(lambda: stored.read(1024 * 1024), b""):
        digest.update(chunk)
    if digest.hexdigest() != sha256:
        raise UploadError("verify failed: read-back SHA-256 mismatch")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--filename", required=True,
                        help="plain .zip basename, e.g. tread_first5_v2.zip")
    parser.add_argument("--expected-sha256",
                        help="required with --staging-repo; checked pre-upload")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--file", help="local path to the zip")
    source.add_argument("--staging-repo",
                        help="private OWNER/REPO holding the release asset")
    parser.add_argument("--release-tag", help="release tag in staging repo")
    args = parser.parse_args(argv)

    try:
        filename = validate_filename(args.filename)
        expected = (args.expected_sha256 or "").lower()
        if expected and not SHA256_RE.match(expected):
            raise UploadError("--expected-sha256 must be 64 hex characters")
        if args.staging_repo and not expected:
            raise UploadError("--expected-sha256 is required with "
                              "--staging-repo")
        if args.staging_repo and not args.release_tag:
            raise UploadError("--release-tag is required with --staging-repo")

        with tempfile.TemporaryDirectory() as tmp:
            if args.file:
                path = Path(args.file)
                if not path.is_file():
                    raise UploadError(f"no such file: {path}")
            else:
                path = Path(tmp) / filename
                download_staging_asset(args.staging_repo, args.release_tag,
                                       filename, path)
            sha256, size = sha256_of(path)
            if size == 0 or size > MAX_BYTES:
                raise UploadError(f"refusing size {size} bytes")
            if expected and sha256 != expected:
                raise UploadError(
                    f"SHA-256 mismatch: got {sha256}, expected {expected}; "
                    "nothing uploaded")
            bucket = os.environ.get("R2_BUCKET", "tread-data")
            key = f"datasets/{filename}"
            upload_create_only(r2_client(), bucket, key, path, sha256, size)
    except UploadError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(f"filename: {filename}")
    print(f"r2_path: s3://{bucket}/{key}")
    print(f"size_bytes: {size}")
    print(f"sha256: {sha256}")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as handle:
            handle.write(
                f"Uploaded `{filename}` to `s3://{bucket}/{key}`\n\n"
                f"- size: {size} bytes\n- SHA-256: `{sha256}`\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
