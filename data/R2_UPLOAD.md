# Uploading training zips to R2

Destination: private bucket `tread-data`, key `datasets/<filename>`.
Uploads are create-only (`If-None-Match: *`, evaluated atomically by R2):
an existing file is never overwritten. After uploading, the object is
read back and its size and SHA-256 verified before success is reported.

## Why a private staging repository?

The manually triggered GitHub Action (`.github/workflows/upload-training-zip.yml`)
needs the zip on its runner, and `workflow_dispatch` has no file-upload
input. The alternatives are unsafe here because **this repository is
public**:

- A release asset in this repo would be downloadable by anyone.
- A presigned/source URL passed as a workflow input would be visible in
  the public run page and logs for as long as it stayed valid.
- Committing the zip would put training images in the repo.

So the zip travels through a **private** staging repository instead:

1. Create a private repo, e.g. `akiymoney/tread-data-staging` (one-time).
2. For each dataset zip: create a release there (any tag, e.g.
   `tread_first5_v2`) and attach the zip as a release asset. Compute its
   SHA-256 locally first (`sha256sum <file>` / `shasum -a 256 <file>`).
3. In this repo: Actions → "Upload training zip to R2" → Run workflow,
   entering the staging repo, release tag, filename and expected SHA-256.
4. The run summary reports filename, `s3://tread-data/datasets/<filename>`,
   size and SHA-256. The staging asset can then be deleted.

Note: GitHub only offers a `workflow_dispatch` workflow in the UI once
the workflow file is on the default branch (`main`), so this cannot run
from the PR branch alone. Merging is the owner's call.

## Secrets (one-time setup)

Repo Settings → Secrets and variables → Actions. Never commit these and
never paste them into a chat:

| Secret | Value |
|---|---|
| `R2_ACCOUNT_ID` | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | R2 API token (Object Read & Write, limited to `tread-data`) |
| `R2_SECRET_ACCESS_KEY` | matching secret |
| `STAGING_GH_TOKEN` | fine-grained PAT, Contents read-only, staging repo only |

Create the R2 token in Cloudflare: R2 → Manage API Tokens → Create API
token → Object Read & Write, scoped to the `tread-data` bucket.

## Running locally instead

On any machine that has the zip and the R2 variables in its environment:

```sh
pip install boto3
R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
  python3 data/upload_training_zip.py \
    --file tread_first5_v2.zip --filename tread_first5_v2.zip
```

## Tests

```sh
python3 data/test_upload_training_zip.py
```

Fake S3 client, no network: filename validation, asset selection,
create-only upload, never-overwrite, read-back verification failure.

## Installing the workflow file

Muse's GitHub App cannot write under `.github/workflows/` (403), so the
workflow ships as `data/upload-training-zip.workflow.yml.txt`.
Move it to `.github/workflows/upload-training-zip.yml` in the GitHub web UI (or locally)
and commit; it becomes runnable once that lands on `main`.
