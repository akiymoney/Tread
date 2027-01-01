"""Makes the lane book that turnlanes.py reads. Runs on GitHub's computers once a month (.github/workflows/lanes.yml), never on our server.
  python lanebook.py plan [small]     the parts of the world, as a matrix for the workflow
  python lanebook.py part NAME DIR    downloads the countries of one part from Geofabrik, keeps the roads with arrows, writes DIR/NAME/<square>.json.gz
  python lanebook.py index DIR        writes DIR/index.json over all parts that are there"""
import datetime
import gzip
import json
import os
import subprocess
import sys
import urllib.request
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
    "asia": ["asia"],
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


def index(out):
    cells = {}
    for f in sorted(Path(out).glob("*/*.json.gz")):
        cells.setdefault(f.name[:-8], []).append(f.parent.name)
    (Path(out) / "index.json").write_text(json.dumps({"built": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M"), "cells": cells}, separators=(",", ":")))
    (Path(out) / "README.md").write_text("The lane book of Treadrive: arrows painted on roads (`turn:lanes`). Made by `lanebook.py` on the main branch, nothing here is edited by hand.\n\nContains data from OpenStreetMap, © OpenStreetMap contributors, available under the Open Database License (ODbL): https://www.openstreetmap.org/copyright\n")
    print("%d squares" % len(cells))


if __name__ == "__main__":
    what, more = sys.argv[1], sys.argv[2:]
    if what == "plan":
        print("parts=" + json.dumps(list(SMALL if more == ["small"] else PARTS)))
    elif what == "part":
        part(*more)
    elif what == "index":
        index(*more)
