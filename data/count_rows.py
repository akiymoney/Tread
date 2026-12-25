#!/usr/bin/env python3
import os, psycopg
with psycopg.connect(os.environ["DATABASE_URL"]) as c:
    for t in ("dataset_versions","images","labels","dataset_version_images","drives","classes"):
        print(t, c.execute(f"SELECT count(*) FROM {t}").fetchone()[0])
