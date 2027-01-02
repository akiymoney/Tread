"""Makes the lane book that turnlanes.py reads. Runs on GitHub's computers once a month (.github/workflows/lanes.yml), never on our server.
  python lanebook.py plan [small|new] the parts of the world, as a matrix for the workflow. new: only those the shelf does not have yet
  python lanebook.py part NAME DIR    downloads the countries of one part from Geofabrik, keeps the roads with arrows, writes DIR/NAME/<square>.json.gz
  python lanebook.py publish NAME DIR  puts them on the shelf on Cloudflare (worker/lanes.js)"""
import datetime
import gzip
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import turnlanes as T

WHERE = "https://download.geofabrik.de/index-v1-nogeom.json"
PARTS = {
    "usa": ["us"],
    "america": ["canada", "mexico", "greenland", "central-america", "us/puerto-rico"],
    "germany": ["germany"],
    "france": ["france", "monaco", "andorra", "guernsey-jersey"],
    "britain": ["united-kingdom", "ireland-and-northern-ireland", "isle-of-man", "iceland", "faroe-islands"],
    "mediterranean": ["italy", "spain", "portugal", "azores", "malta", "greece", "cyprus"],
    "middle": ["austria", "switzerland", "liechtenstein", "belgium", "netherlands", "luxembourg", "czech-republic", "slovakia", "slovenia", "hungary"],
    "north": ["denmark", "norway", "sweden", "finland", "estonia", "latvia", "lithuania", "poland"],
    "east": ["albania", "belarus", "bosnia-herzegovina", "bulgaria", "croatia", "georgia", "kosovo", "macedonia", "moldova", "montenegro", "romania", "serbia", "turkey", "ukraine"],
    "southamerica": ["south-america"],
    "oceania": ["australia-oceania"],
    "africa": ["africa"],
    "japan": ["japan"],
    "china": ["china", "taiwan", "south-korea", "north-korea", "mongolia"],
    "india": ["india", "pakistan", "bangladesh", "nepal", "bhutan", "sri-lanka", "maldives"],
    "southeast": ["indonesia", "philippines", "vietnam", "thailand", "malaysia-singapore-brunei", "myanmar", "laos", "cambodia"],
    "orient": ["gcc-states", "israel-and-palestine", "iran", "iraq", "jordan", "lebanon", "syria", "yemen", "armenia", "azerbaijan", "afghanistan", "kazakhstan", "kyrgyzstan", "tajikistan", "turkmenistan", "uzbekistan"],
    "russia": ["russia"],
}
SMALL = {"small": ["monaco", "liechtenstein"]}            # for the check of a pull request
KEYS = ["w/turn:lanes", "w/turn:lanes:forward", "w/turn:lanes:backward"]


def run(*a, **k):
    print("+", *a, flush=True)
    return subprocess.run(a, check=True, **k)


def sort(lines, cells):
    """The roads osmium writes, one per line -> pieces in their squares. One at the edge of a square is in both."""
    for line in lines:
        line = line.strip("\x1e\n\r ")
        if not line:
            continue
        f = json.loads(line)
        if f["geometry"]["type"] != "LineString":
            continue
        for p in T.pieces(f["properties"], [(c[1], c[0]) for c in f["geometry"]["coordinates"]]):
            for sq in {T.square(p[0] + a, p[1] + b) for a in (-.0006, .0006) for b in (-.0006, .0006)}:
                cells.setdefault(sq, {})[json.dumps(p, separators=(",", ":"))] = 1


def part(name, out):
    with urllib.request.urlopen(WHERE, timeout=55) as r:
        at = {f["properties"]["id"]: f["properties"]["urls"]["pbf"] for f in json.load(r)["features"] if "pbf" in f["properties"].get("urls", {})}
    cells, missing = {}, []
    for land in {**PARTS, **SMALL}[name]:
        if land not in at:
            missing.append(land)
            continue
        run("curl", "-fsSL", "--retry", "5", "--retry-delay", "34", "-A", "Treadrive lane book (+https://www.treadrive.com)", "-o", "in.pbf", at[land])
        run("osmium", "tags-filter", "--no-progress", "-O", "-o", "roads.pbf", "in.pbf", *KEYS)
        os.remove("in.pbf")
        run("osmium", "export", "--no-progress", "-O", "-f", "geojsonseq", "--geometry-types=linestring", "-o", "roads.txt", "roads.pbf")
        before = sum(map(len, cells.values()))
        with open("roads.txt", encoding="utf-8") as f:
            sort(f, cells)
        print("%s: %d" % (land, sum(map(len, cells.values())) - before), flush=True)
    if missing:
        print("::warning::not on the list of Geofabrik: " + ", ".join(missing))
    d = Path(out) / name
    d.mkdir(parents=True, exist_ok=True)
    for sq, P in cells.items():
        (d / (sq + ".json.gz")).write_bytes(gzip.compress(("[" + ",".join(P) + "]").encode(), mtime=0))
    print("%s: %d squares" % (name, len(cells)))


def plan(which=""):
    """After a merge only what is missing is made. Nothing missing, or the shelf does not answer: all of it, as every month."""
    if which == "small":
        return list(SMALL)
    if which == "new":
        try:
            with urllib.request.urlopen(urllib.request.Request(T.BOOK + "index.json", headers={"User-Agent": "Treadrive lane book"}), timeout=34) as r:
                have = {p for L in json.load(r)["cells"].values() for p in L}
            return [p for p in PARTS if p not in have] or list(PARTS)
        except (OSError, ValueError, KeyError) as e:
            print("the shelf does not answer:", e, file=sys.stderr)
    return list(PARTS)


def _pass():
    """A pass GitHub signs for this very run, good for a few minutes. There is no key to keep or to lose."""
    r = urllib.request.Request(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=treadrive-lanes", headers={"Authorization": "bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
    with urllib.request.urlopen(r, timeout=21) as a:
        return json.load(a)["value"]


def _put(name, body, token):
    for wait in (3, 13, 34, 0):
        try:
            with urllib.request.urlopen(urllib.request.Request(T.BOOK + name, data=body, method="PUT", headers={"Authorization": "Bearer " + token, "User-Agent": "Treadrive lane book"}), timeout=34):
                return
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 413) or not wait:
                raise
        except OSError:
            if not wait:
                raise
        time.sleep(wait)


def publish(name, out):
    """All squares of a part, and its list last: until then readers see the old one."""
    files = sorted((Path(out) / name).glob("*.json.gz"))
    if not files:
        raise SystemExit("nothing to publish")
    with ThreadPoolExecutor(8) as pool:
        for i in range(0, len(files), 233):                 # a fresh pass now and then
            token = _pass()
            list(pool.map(lambda f: _put("%s/%s" % (name, f.name), f.read_bytes(), token), files[i:i + 233]))
    built = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M")
    _put(name + "/index.json", json.dumps({"built": built, "cells": [f.name[:-8] for f in files]}).encode(), _pass())
    print("%s: %d squares published" % (name, len(files)))


if __name__ == "__main__":
    what, more = sys.argv[1], sys.argv[2:]
    if what == "plan":
        print("parts=" + json.dumps(plan(*more)))
    elif what == "part":
        part(*more)
    elif what == "publish":
        publish(*more)
