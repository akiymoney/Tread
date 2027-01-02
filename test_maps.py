"""Directions through the server, its limits, and the recording rule by country. No network and no key needed."""
import contextlib, io, json, os, urllib.error
import directions as D
import recording_rules as R

SECRET = "not-a-real-key-123"


@contextlib.contextmanager
def geo(answer, keyed=True):
    """Pretend to be Geoapify. answer: a dict, or an HTTP error number."""
    asked, real = [], D.urllib.request.urlopen

    def urlopen(url, timeout=None):
        asked.append(url)
        if isinstance(answer, int):
            raise urllib.error.HTTPError(url, answer, "no", {}, io.BytesIO(b"{}"))
        return io.BytesIO(json.dumps(answer(url) if callable(answer) else answer).encode())
    D.urllib.request.urlopen = urlopen
    if keyed: os.environ["GEOAPIFY_KEY"] = SECRET
    else: os.environ.pop("GEOAPIFY_KEY", None)
    D._hits.clear(); D._day[:] = [None, 0]
    try: yield asked
    finally:
        D.urllib.request.urlopen = real; os.environ.pop("GEOAPIFY_KEY", None)


def step(kind, i, j, streets=(), **k):
    return {"from_index": i, "to_index": j, "distance": 100, "time": 10, "instruction": {"type": kind, "text": "", "streets": list(streets), **k}}


def trip(dist=9000):
    line = [[-95.37, 29.76], [-95.38, 29.76], [-95.38, 29.75], [-95.40, 29.75]]
    return {"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": {"type": "MultiLineString", "coordinates": [line]},
            "properties": {"distance": dist, "time": 700, "legs": [{"distance": dist, "time": 700, "steps": [
                step("StartAt", 0, 1, ["Main Street"]), step("Left", 1, 2, ["Travis Street"]), step("SomethingNew", 2, 2),
                step("ExitRight", 2, 3, [], exitNumber=["763"], exitTowards=["Galveston"]), step("DestinationReachedLeft", 3, 3)]}]}}]}


HERE, THERE = [29.76, -95.37], [29.75, -95.40]


def refused(f, status, code):
    try: f()
    except D.Refused as e:
        assert (e.status, e.code) == (status, code), (e.status, e.code)
        assert SECRET not in e.text + repr(e); return e
    raise AssertionError("not refused")


def test_route_in_the_shape_the_app_reads():
    with geo(trip()) as asked:
        r = D.route(HERE, THERE, "a")
    assert "waypoints=29.760000,-95.370000|29.750000,-95.400000" in asked[0], asked
    s = r["legs"][0]["steps"]
    assert [x["maneuver"]["type"] for x in s] == ["depart", "turn", "off ramp", "arrive"]
    assert s[0]["maneuver"]["bearing_after"] == 270 and s[1]["maneuver"]["modifier"] == "left" and s[1]["name"] == "Travis Street"
    assert s[1]["maneuver"]["location"] == [-95.38, 29.76] and s[3]["maneuver"]["location"] == [-95.40, 29.75]
    assert (s[2]["exit_no"], s[2]["toward"]) == ("763", "Galveston") and r["duration"] == 700 and len(r["geometry"]["coordinates"]) == 4
    assert SECRET not in json.dumps(r)


def test_toll_roads():
    """Pieces that follow each other are one toll road, the free way asks for no tolls, and that is counted."""
    def paid(url):
        j = trip(); s = j["features"][0]["properties"]["legs"][0]["steps"]
        if "avoid=tolls" not in url: s[1]["toll"] = s[2]["toll"] = True
        return j
    with geo(paid) as asked:
        r = D.route(HERE, THERE, "t"); assert r["tolls"] == [[1, 200]] and D._day[1] == 4 and not any("avoid" in u for u in asked), r
        f = D.route(HERE, THERE, "t", free=True); assert "tolls" not in f and len(asked) == 3 and "avoid=tolls" in asked[2] and "type=short" not in asked[2] and D._day[1] == 7
        assert "tolls" not in D.route(HERE, THERE, "t", way="bike", free=True) and "avoid" not in asked[3]
    with geo(paid) as asked:
        D.route(HERE, THERE, "t", free=True, around=[[29.7, -95.4], [29.71, -95.41]]); assert "avoid=tolls|location:29.700000,-95.400000|location:29.710000,-95.410000" in asked[0] and len(asked) == 1 and D._day[1] == 4, asked
        refused(lambda: D.route(HERE, THERE, "t", around=["x"]), 400, "bad")
    s = lambda i, t, m=100: {"from_index": i, "distance": m, **({"toll": t} if t is not None else {})}
    assert D.tolls([s(0, None), s(1, True), s(2, False), s(3, True), s(4, True)], 9) == [[1, 100], [3, 200]] and D.tolls([s(0, True, 0), s(1, "yes")], 9) == []


def test_speed_limits():
    """The numbers Geoapify gave for Houston on January 1: km/h, each road on its own. One it only assumes is none."""
    s = lambda i, v, w=None, m=100, c="primary": {"from_index": i, "distance": m, "speed_limit": v, "speed": v if w is None else w, "road_class": c}
    L = lambda steps, lands=("us",): D.limits(steps, 99, list(lands))
    assert L([s(0, 48), s(4, 48), s(9, 48, 41), s(20, 97), s(30, 72), s(99, 72, m=0)]) == {"unit": "mph", "us": True, "at": [[0, 30], [9, 0], [20, 60], [30, 45]]}
    for km, mph in ((32, 20), (40, 25), (56, 35), (64, 40), (80, 50), (89, 55), (105, 65), (113, 70), (121, 75), (129, 80), (137, 85)): assert L([s(0, km)])["at"] == [[0, mph]], km
    assert L([s(0, 50), s(3, 130)], ["de"]) == {"unit": "km/h", "us": False, "at": [[0, 50], [3, 130]]} and L([s(0, 48)], ["GB"]) == {"unit": "mph", "us": False, "at": [[0, 30]]}
    assert L([s(0, 48)], ["us", "ca"]) is None and L([s(0, 48)], []) is None and D.limits([s(0, 48)], 99, None) is None and D.limits([s(0, 48)], 99, "us")
    assert L([s(0, 48, c="service_other")]) is None and L([s(0, None, 48), s(1, "48"), s(2, 255), s(3, True)]) is None and L([{"from_index": 0, "distance": 5}]) is None
    def signed(url):
        j = trip(); g = j["features"][0]["properties"]["legs"][0]; g["country_code"] = ["us"]
        if "route_details" in url:
            for x in g["steps"]: x.update(speed=72, speed_limit=72, road_class="primary")
        return j
    with geo(signed) as asked:
        assert D.route(HERE, THERE, "l")["limits"] == {"unit": "mph", "us": True, "at": [[0, 45]]} and all("details=instruction_details,route_details" in u for u in asked) and D._day[1] == 4
        assert "limits" not in D.route(HERE, THERE, "l", way="bike") and "route_details" not in asked[-1]
        D._day[1] = int(D.DAY_CREDITS * D.SIGNS); assert "limits" not in D.route(HERE, THERE, "l") and "route_details" not in asked[-1], "the rest of the day is for routes"


def test_hardly_a_road():
    """Miles of sand on the way to the beach: said before anybody drives there. A ferry may be slow."""
    s = lambda m, sec, kind=None: {"distance": m, "time": sec, "instruction": {"type": kind}}
    assert D.rough([s(50000, 2000), s(48000, 90000)]) and D.rough([s(3000, 900)])
    assert not D.rough([s(2900, 9000)]) and not D.rough([s(5000, 900)]) and not D.rough([s(9000, 9000, "FerryEnter")]) and not D.rough([s(None, None)])


def test_opening_hours():
    """The place itself, by its name, and only what the map says."""
    def p(name, hours=None, lat=29.76, **raw):
        return {"properties": {"name": name, "lat": lat, "lon": -95.37, "timezone": {"name": "America/Chicago"}, "datasource": {"raw": {**raw, **({"opening_hours": hours} if hours else {})}}}}
    with geo({"features": [p("Nail Salon", "24/7"), p("Crumbville Bakery", "Mo-Fr 08:00-18:00"), p(None, "Mo-Su 05:00-23:00", brand="Shell")]}) as asked:
        assert D.hours("Crumbville Bakery", HERE, "o") == {"hours": "Mo-Fr 08:00-18:00", "zone": "America/Chicago"} and "circle:-95.37000,29.76000,144" in asked[0] and D._day[1] == 1
        assert D.hours("Shell", HERE, "o")["hours"] == "Mo-Su 05:00-23:00" and D.hours("Taco Stand", HERE, "o") is None
        refused(lambda: D.hours("", HERE), 400, "bad"); refused(lambda: D.hours("Shell", "x"), 400, "bad")
    with geo({"features": [p("Crumbville Bakery")]}): assert D.hours("Crumbville Bakery", HERE, "o") is None, "no hours on the map: no guess"


def test_his_own_way():
    with geo(trip()) as asked: r = D.route(HERE, THERE, "v", via=[29.77, -95.38])
    assert "waypoints=29.760000,-95.370000|29.770000,-95.380000|29.750000,-95.400000" in asked[0] and "intermediate_waypoint_mode=pass_through" in asked[0] and r["duration"] == 700, asked
    with geo(trip()) as asked: D.route(HERE, THERE, "v", way="bike", via=[29.77, -95.38]); assert "pass_through" not in asked[0]
    with geo(trip()) as asked: refused(lambda: D.route(HERE, THERE, "v", via="x"), 400, "bad"); assert not asked


def test_the_shorter_one():
    """Dec 31, Houston: 3.5 miles and 7 minutes were shown, 2.2 miles and 5 minutes were there."""
    def two(usual, short):
        def answer(url):
            d, t = short if "type=short" in url else usual; j = trip(d); j["features"][0]["properties"]["time"] = t; return j
        with geo(answer): return D.route(HERE, THERE, "s")["distance"]
    assert two((5600, 420), (3500, 300)) == 3500, "shorter and faster"; assert two((5600, 420), (5000, 480)) == 5000, "shorter, a minute more"
    assert two((5600, 420), (3500, 481)) == 5600, "over a minute more: no"; assert two((3500, 300), (5600, 290)) == 3500
    with geo(lambda url: {"features": []} if "type=short" in url else trip()): assert D.route(HERE, THERE, "s")["distance"] == 9000, "no second answer: the first one stands"
    with geo(lambda url: trip(8000) if "type=short" in url else {"features": []}): assert D.route(HERE, THERE, "s")["distance"] == 8000, "and the other way round"
    with geo(trip()) as asked:
        try: D.route(HERE, [48.1, 11.5], "s")
        except D.Refused: pass
        assert len(asked) == 1, "a long trip: one question"


def test_by_car_by_bike_and_on_foot():
    for way, mode in (("car", "drive"), ("bike", "bicycle"), ("foot", "walk")):
        with geo(trip()) as asked:
            r = D.route(HERE, THERE, "w" + way, way=way)
        assert len(asked) == (2 if way == "car" else 1) and "mode=" + mode in asked[0] and "traffic" not in asked[0] and "busy" not in r and "roads" not in r
    refused(lambda: D.route(HERE, THERE, "w", way="rocket"), 400, "bad"); refused(lambda: D.route(HERE, THERE, "w", way=["car"]), 400, "bad")


def test_no_guess_about_busy_days():
    """One route, one question. "Maybe 1 hr 10 min if it's busy" came from the kind of road, not from anything anybody saw."""
    with geo(trip()) as asked:
        r = D.route(HERE, THERE, "b")
    assert len(asked) == 2 and "traffic" not in asked[0] + asked[1] and "busy" not in r
    here = os.path.dirname(os.path.abspath(__file__)); code = [f for f in os.listdir(here) if f.endswith((".py", ".js", ".html")) and not f.startswith("test_")]
    for f in code:
        text = open(os.path.join(here, f), encoding="utf-8").read()
        assert "approximated" not in text and "rt.busy" not in text and "if it’s busy" not in text and "if it's busy" not in text and "traffic could add" not in text, f


def test_no_key_and_errors_never_show_the_key():
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        with geo(trip(), keyed=False) as asked:
            refused(lambda: D.route(HERE, THERE), 503, "nokey"); assert not asked
        for http, want in ((400, (404, "noroute")), (401, (502, "down")), (429, (429, "full")), (500, (502, "down"))):
            with geo(http): refused(lambda: D.route(HERE, THERE), *want)
        with geo({"features": []}): refused(lambda: D.route(HERE, THERE), 502, "down")
        with geo(trip()): refused(lambda: D.route([48.1, 11.5], THERE), 502, "down")   # an answer that starts somewhere else
        for bad in (None, [1], ["x", 2], [float("nan"), 0], [91, 0]):
            with geo(trip()) as asked: refused(lambda: D.route(bad, THERE), 400, "bad"); assert not asked
    assert SECRET not in out.getvalue() and "29.7" not in out.getvalue(), out.getvalue()


def test_limits():
    with geo(trip()) as asked:
        for _ in range(D.PHONE_HOUR): D.route(HERE, THERE, "a", "ip")
        refused(lambda: D.route(HERE, THERE, "a", "ip"), 429, "slow")
        D.route(HERE, THERE, "b", "ip"); assert len(asked) == 70 and D._day[1] == 140, "two questions a route, each with its speed limits"
        D._day[1] = D.DAY_CREDITS
        assert refused(lambda: D.route(HERE, THERE, "c", "ip"), 429, "full").text.startswith("Directions are full for today")
        assert len(asked) == 70
        D._day[0] = "yesterday"; D.route(HERE, THERE, "c", "ip"); assert D._day[1] == 4
        D._day[1] = D.DAY_CREDITS - 1; D.route(HERE, THERE, "c", "ip"); assert D._day[1] == D.DAY_CREDITS, "the last credit of the day still gives a route"
    with geo(trip(2_600_000)):
        D.route(HERE, [48.1, 11.5], "a"); assert D._day[1] == 7, "1 and its speed limits, and 1 for each full 500 km"


def test_find():
    with geo({"results": [{"lat": 29.7, "lon": -95.4, "housenumber": "1200", "street": "Westheimer Road", "city": "Houston", "x": 1}]}) as asked:
        a = D.find("1200 Westheimer", HERE, "a")
    assert a["housenumber"] == "1200" and "x" not in a and "bias=proximity:-95.370,29.760" in asked[0]
    with geo({"results": []}): assert D.find("nowhere at all") is None


def test_suggest():
    one = {"lat": 29.7, "lon": -95.4, "name": "Hermann Park", "city": "Houston", "x": 1}
    with geo({"results": [one, {"name": "no position"}]}) as asked:
        a = D.suggest("Hermann P", HERE, "s1")
        assert D.suggest("He", HERE, "s1") == [] and len(asked) == 1, "too short to ask"
    assert len(a) == 1 and a[0]["name"] == "Hermann Park" and "x" not in a[0] and "geocode/autocomplete" in asked[0] and "bias=proximity:-95.37,29.76" in asked[0]
    with geo({"results": [one]}):
        import time
        D._day[:] = [time.strftime("%Y-%m-%d", time.gmtime()), int(D.DAY_CREDITS * D.TYPING)]
        try:
            D.suggest("Hermann P", HERE, "s2"); raise SystemExit("took the routes' credits")
        except D.Refused as e:
            assert e.code == "full"
        assert D.find("Hermann Park", HERE, "s2"), "routes and addresses still have theirs"
    D._day[:] = [None, 0]


def spot(name, lat, lon, cats=(), **k):
    return {"type": "Feature", "properties": {"name": name, "lat": lat, "lon": lon, "categories": list(cats), "secret_extra": 1, **k}}


def test_nearby():
    far = [spot("F%d" % i, 29.8 + i / 100, -95.37) for i in range(15)]
    with geo({"features": far + [spot("Shell", 29.765, -95.37, ["service.vehicle", "service.vehicle.fuel"], street="Main Street"), spot(None, 29.761, -95.37)]}) as asked:
        p = D.nearby("gas", HERE, "a")
    assert [x["name"] for x in p] == [None, "Shell"] + ["F%d" % i for i in range(11)] and "secret_extra" not in p[0], "13 closest, closest first"
    assert "v2/places?categories=service.vehicle.fuel&" in asked[0] and "circle:-95.3700,29.7600,48280" in asked[0] and "limit=20" in asked[0] and len(asked) == 1
    with geo({"features": [spot("Lot", 29.761, -95.37, ["parking.cars", "access_limited.private"]), spot("Gate", 29.762, -95.37, ["no_access"]), spot(None, 29.763, -95.37, ["parking.cars"])]}):
        assert [x["lat"] for x in D.nearby("parking", HERE)] == [29.763], "private lots are left out"
        assert D._day[1] == 2, "too few close by, so it looked farther"
    f = spot(None, 29.761, -95.37); f["properties"]["datasource"] = {"raw": {"brand": "Shell;x", "operator": "Joe"}}
    with geo({"features": [f, spot(None, 29.762, -95.37)]}): assert [x["name"] for x in D.nearby("gas", HERE)] == ["Shell", None], "the brand, when the map has no name"
    with geo({"features": [spot(None, 29.761, -95.37), spot("Taco", 29.762, -95.37)]}): assert [x["name"] for x in D.nearby("food", HERE)] == ["Taco"]
    with geo({"features": []}) as asked:
        assert D.nearby("gas", HERE) == []
        for k in ("banks", ["gas"], {}, None): refused(lambda: D.nearby(k, HERE), 400, "bad")
        refused(lambda: D.nearby("gas", None), 400, "bad"); assert len(asked) == 2
    with geo({}, keyed=False) as asked: refused(lambda: D.nearby("gas", HERE), 503, "nokey"); assert not asked


def test_farther_only_when_too_few():
    close = lambda n: [spot("N%d" % i, 29.77 + i / 100, -95.37) for i in range(n)]
    away = [spot("Away%d" % i, 30.6 + i / 10, -95.37) for i in range(9)]
    town = lambda n: (lambda url: {"features": close(n) + (away if "233000" in url else [])})
    with geo(town(5)) as asked: assert len(D.nearby("gas", HERE)) == 5 and len(asked) == 1 and D._day[1] == 1, "enough within 30 miles: one credit, nothing farther"
    with geo(town(2)) as asked: assert [x["name"] for x in D.nearby("gas", HERE)] == ["N0", "N1", "Away0", "Away1", "Away2"] and len(asked) == 2, "farther ones only fill the card"
    lots = [spot("P%d" % i, 29.77, -95.37, ["access_limited.private"]) for i in range(20)]
    with geo({"features": lots}) as asked: assert D.nearby("parking", HERE) == [] and len(asked) == 1, "a wider look would bring the same 20"
    def broken(url):
        if "233000" in url: raise OSError("down")
        return {"features": close(2)}
    with geo(broken): assert len(D.nearby("gas", HERE)) == 2, "the wide look failed: keep what we have"


def test_too_fast_is_asked_once_more():
    keep, D.BREATH = D.BREATH, 0
    try:
        with geo(429) as asked: refused(lambda: D.nearby("gas", HERE), 429, "full"); assert len(asked) == 2
    finally: D.BREATH = keep


def test_recording_rule():
    full = dict(houston=(29.76, -95.37), pier=(29.2855, -94.789), key_west=(24.5465, -81.7975), honolulu=(21.28, -157.83), anchorage=(61.2, -149.9))
    for n, p in full.items(): assert R.look(*p)["recording"] == "full", n
    off = dict(Germany=(52.52, 13.405), France=(48.8566, 2.3522), Mexico=(25.67, -100.31), Canada=(45.42, -75.7))
    for n, p in off.items(): assert R.look(*p)["recording"] == "off" and R.look(*p)["why"] == f"Recording is off in {n}.", R.look(*p)
    assert R.look(27.506, -99.507)["why"] == "Recording is off this close to the Mexico border."   # Laredo
    assert R.look(42.33, -83.05)["recording"] == "off"       # Detroit's river side
    assert R.look(26, -90)["country"] is None and R.look(26, -90)["recording"] == "off"   # open sea
    assert 400_000 < R.look(29.76, -95.37)["room_m"] <= 500_000
    a = R.look(28.4, -99.5); b = R.look(28.0, -99.5)
    assert a["room_m"] > b["room_m"] > 0
    assert R.look(32.72, -117.16)["recording"] == "full" and R.look(32.72, -117.16, 30_000)["recording"] == "off"   # not sure where: the stricter one
    for bad in ((None, 1), (91, 0), (float("nan"), 0), ("x", 0)):
        try: R.look(*bad); assert False, bad
        except (TypeError, ValueError): pass


def test_server_paths():
    try:
        import main
        from fastapi.testclient import TestClient
    except ImportError as e:
        print("   (skipped here: %s)" % e); return
    c = TestClient(main.app)
    assert c.get("/api/maps").json() == {"directions": None, "traffic": None}   # no keys here: neither directions nor TomTom
    r = c.post("/api/route", json={"from": HERE, "to": THERE}); assert r.status_code == 503 and r.json()["code"] == "nokey"
    assert c.post("/api/recording-rule", json={"lat": 29.76, "lon": -95.37}).json()["recording"] == "full"
    assert c.post("/api/recording-rule", json={}).status_code == 400
    with geo(trip()):
        assert c.get("/api/maps").json() == {"directions": "geoapify", "traffic": None}
        r = c.post("/api/route", json={"from": HERE, "to": THERE}, headers={"X-Tread-Phone": "a"})
        assert r.status_code == 200 and SECRET not in r.text
        assert c.post("/api/find", json={"q": "x"}).status_code == 400
        assert c.post("/api/nearby", json={"kind": "banks", "near": HERE}).status_code == 400
    with geo({"features": [spot("Shell", 29.765, -95.37)]}):
        r = c.post("/api/nearby", json={"kind": "gas", "near": HERE}); assert r.json()["places"][0]["name"] == "Shell" and SECRET not in r.text
        assert c.post("/api/suggest", json={"q": "Hermann", "near": HERE}).status_code == 200
    assert "TreadMaps" in c.get("/").text
    # the old address sends people on, and only people
    page, old = {"accept": "text/html,*/*"}, "http://old.onrender.com"
    go = lambda url, **h: c.get(url, headers={**page, **h}, follow_redirects=False)
    assert go(old + "/").status_code == 200, "no old address set: nothing moves"
    os.environ["RENDER_EXTERNAL_HOSTNAME"] = "old.onrender.com"
    r = go(old + "/"); assert r.status_code == 302 and r.headers["location"] == "https://www.treadrive.com/" and r.headers["cache-control"] == "no-store"
    assert go(old + "/?old").status_code == 200 and go(old + "/admin").status_code == 200 and go("https://www.treadrive.com/").status_code == 200
    assert c.get(old + "/", headers={"accept": "*/*"}, follow_redirects=False).status_code == 200, "Render's own check"
    os.environ["IS_PULL_REQUEST"] = "true"; assert go(old + "/").status_code == 200, "a preview stays where it is"
    del os.environ["RENDER_EXTERNAL_HOSTNAME"], os.environ["IS_PULL_REQUEST"]


for n, f in list(globals().items()):
    if n.startswith("test_"): f(); print("ok", n)
