"""TomTom's tiles, read by hand. The tile here is made by hand too: no network and no key needed."""
import contextlib, io, json, math, os, urllib.error
os.environ.pop("DATABASE_URL", None)
import tomtom as T

SECRET, CX, CY = "not-a-real-key-456", 963, 1691


def num(n):
    out = b""
    while n > 127:
        out += bytes([n & 127 | 128]); n >>= 7
    return out + bytes([n])


zig = lambda n: n * 2 if n >= 0 else -2 * n - 1
def f(k, v): return num(k << 3) + num(v) if isinstance(v, int) else num(k << 3 | 2) + num(len(v)) + v


def tile(*incidents, name="Traffic incident flow"):
    keys, vals, feats = [], [], b""
    for tags, line in incidents:
        t = []
        for k, v in tags.items():
            if k not in keys: keys.append(k)
            if (k, v) not in vals: vals.append((k, v))
            t += [keys.index(k), vals.index((k, v))]
        (x, y), g = line[0], []
        g += [1 | 1 << 3, zig(x), zig(y), 2 | (len(line) - 1) << 3]
        for a, b in line[1:]: g += [zig(a - x), zig(b - y)]; x, y = a, b
        feats += f(2, f(2, b"".join(map(num, t))) + f(3, 2) + f(4, b"".join(map(num, g))))
    v = b"".join(f(4, f(1, x.encode()) if isinstance(x, str) else f(4, x)) for _, x in vals)
    return f(3, f(15, 2) + f(1, name.encode()) + feats + b"".join(f(3, k.encode()) for k in keys) + v + f(5, 4096))


@contextlib.contextmanager
def tom(answer, keyed=True):
    asked, real = [], T.urllib.request.urlopen

    def urlopen(r, timeout=None):
        asked.append(r.full_url); a = answer(r.full_url) if callable(answer) else answer
        if isinstance(a, int): raise urllib.error.HTTPError(r.full_url, a, "no", {}, io.BytesIO(b""))
        return io.BytesIO(a)
    T.urllib.request.urlopen = urlopen; T._day[:] = [None, 0]; T._rest[0] = 0; T._switch.update(on=None, till=0)
    os.environ.pop("TOMTOM_KEY", None)
    if keyed: os.environ["TOMTOM_KEY"] = SECRET
    try: yield asked
    finally: T.urllib.request.urlopen = real; os.environ.pop("TOMTOM_KEY", None)


cell = "12/%d/%d" % (CX, CY)
with tom(tile(({"id": "a", "icon_category_0": 6, "delay": 600}, [(0, 2048), (4096, 2048)]))) as asked:
    got = T.ahead([cell, cell, "12/9999/1", "11/1/1", 7, "x"])
    assert len(asked) == 1 and "/12/963/1691.pbf?key=" in asked[0] and len(got) == 1 and got[0]["what"] == "jam" and got[0]["min"] == 10 and got[0]["t"] == 1, got
    (la, lo), (lb, lp) = got[0]["line"][0], got[0]["line"][-1]
    assert abs(lo - (CX / 4096 * 360 - 180)) < 1e-4 and abs(lp - ((CX + 1) / 4096 * 360 - 180)) < 1e-4 and abs(la - math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (CY + .5) / 4096))))) < 1e-4 and la == lb
    T.ahead([cell]); assert len(asked) == 2 and T._day[1] == 2 and not hasattr(T, "_kept"), "nothing is kept or shared: that is TomTom's rule"

# one jam over two tiles shares its delay, and the edges that overlap count once
two = tile(({"id": "a", "icon_category": 6, "delay": 600}, [(-400, 100), (4500, 100)]))
with tom(two):
    g = T.ahead([cell, "12/%d/%d" % (CX + 1, CY)]); assert len(g) == 2 and abs(sum(x["min"] for x in g) - 10) < .05 and abs(g[0]["min"] - 5) < .05, g

kinds = [({"id": str(i), "icon_category_0": c, **({"delay": d} if d else {})}, [(100, i * 99), (900, i * 99)]) for i, (c, d) in enumerate([(8, 0), (1, 60), (9, 0), (9, 420), (11, 0), (14, 0), (6, 60), (2, 0), (7, 0)])]
with tom(tile(*kinds)):
    g = T.ahead([cell]); assert [(x["what"], round(x["min"]), x.get("works", 0)) for x in g] == [("closed", 0, 0), ("crash", 1, 0), ("works", 0, 1), ("jam", 7, 1), ("water", 0, 0), ("breakdown", 0, 0), ("jam", 1, 0), ("lane", 0, 1)] and [x.get("small") for x in g if x["what"] == "jam"] == [None, 1], g
with tom(tile(({"icon_category_0": 6, "icon_category_1": 8, "icon_category": 13}, [(1, 1), (900, 900)]))): assert T.ahead([cell])[0]["what"] == "closed", "several at one spot: the one that matters"
with tom(tile(({"icon_category": 8}, [(1, 1), (900, 900)]), name="Traffic incident POI")): assert T.ahead([cell]) == [], "the dots are not the road"
with tom(b""): assert T.ahead([cell]) == [], "an empty tile: nothing reported"

out = io.StringIO()
with contextlib.redirect_stdout(out):
    for bad in (b"\x1a\xff\xff\x03abc", 500, 403, 429):
        with tom(bad) as asked: assert T.ahead([cell]) is None, "nobody knows is not the same as nothing"
    with tom(403) as asked:
        T.ahead([cell]); T.ahead([cell]); assert len(asked) == 1 and T.state()["refused"], "a key that is refused is left alone for an hour"
assert SECRET not in out.getvalue() and "key=" not in out.getvalue()
with tom(b"", keyed=False) as asked: assert T.ahead([cell]) is None and not asked and not T.on()
with tom(b"") as asked: T._day[:] = [T.time.strftime("%Y-%m-%d", T.time.gmtime()), T.DAY]; assert T.ahead([cell]) is None and not asked, "the day is used up"
for bad in (None, "x", {}):
    try: T.ahead(bad); raise SystemExit("taken")
    except ValueError: pass


# the switch
class Db:
    row, there, down = None, False, False

    def __enter__(self):
        if Db.down: raise OSError("away")
        return self

    def __exit__(self, *a): pass

    def execute(self, q, a=()):
        if "CREATE TABLE" in q: Db.there = True
        elif q.startswith("INSERT"): Db.row = {"is_on": a[0]}
        r = {"t": "switches" if Db.there else None} if "to_regclass" in q else Db.row
        return type("R", (), {"fetchone": lambda s: r})()


T._db, os.environ["DATABASE_URL"] = Db, "x"
with contextlib.redirect_stdout(io.StringIO()):
    with tom(b"") as asked:
        assert T.on(), "never touched: on"
        assert T.switch(False)["on"] is False and not T.on() and T.ahead([cell]) is None and not asked, "off means not one question"
        T._switch["till"] = 0; assert not T.on(), "and it stays off"
        Db.down = True; T._switch["till"] = 0; assert not T.on(); T._switch.update(on=None, till=0); assert not T.on(), "a database that is away never switches it on"
        Db.down = False; assert T.switch(True)["on"] and T.on()
    try: T.switch("yes"); raise SystemExit("taken")
    except ValueError: pass
os.environ.pop("DATABASE_URL")
print("tomtom: ok")
