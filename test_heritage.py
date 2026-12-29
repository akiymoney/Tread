"""World Heritage stickers: real places, a look that suits them, and an old list rather than none."""
import json

import feeds
import heritage as H

R = lambda n, p, c=1, end=None: {"name_en": n, "category_id": c, "date_end": end, "coordinates": {"type": "Feature", "geometry": {"type": "MultiPoint", "coordinates": p}}}
got = H.read([R("Moravian Church Settlements", [[9.5, 55.35], [-75.38, 40.62], [-6.35, 54.8], [10.02, 55.3]]), R("Taos Pueblo", [[-105.546, 36.438]]), R("Taken Off", [[1, 1]], end="2009"), {"name_en": "Broken"}, R("Nowhere", []),
              {"name_en": "Point", "category_id": 2, "coordinates": {"geometry": {"type": "Point", "coordinates": [5, 6]}}}])
assert [g[1] for g in got] == ["Moravian Church Settlements", "Taos Pueblo", "Point"], got
assert got[0][2:] in ([55.35, 9.5], [54.8, -6.35], [55.3, 10.02]), "on one of its places, not in the Atlantic"
assert got[1] == ["town", "Taos Pueblo", 36.438, -105.546] and got[2] == ["peaks", "Point", 6.0, 5.0]
for n, k in {"Cologne Cathedral": "church", "Wartburg Castle": "castle", "Hanseatic City of Lübeck": "town", "Wadden Sea": "beach", "Monastic Island of Reichenau": "church", "Zollverein Coal Mine Industrial Complex in Essen": "works", "San Antonio Missions": "mission", "Upper Middle Rhine Valley": "peaks", "Stonehenge, Avebury and Associated Sites": "relic", "Museumsinsel (Museum Island), Berlin": "columns", "Yellowstone National Park": "peaks", "Auschwitz Birkenau German Nazi Concentration and Extermination Camp": "monument", "Kasbah of Algiers": "castle", "Historic Centre of Sheki with the Khan’s Palace": "dome", "Pont du Gard (Roman Aqueduct)": "bridge"}.items():
    assert H.look_of(n, 1) == k, (n, H.look_of(n, 1))
assert H.short("The Palaces of King Ludwig II of Bavaria: Neuschwanstein, Linderhof, Schachen and Herrenchiemsee") == "The Palaces of King Ludwig II of Bavaria" and len(H.short("word " * 40)) <= 87
n = []
feeds.get = lambda url, **k: n.append(url) or json.dumps([R("Site %d" % i, [[i / 10, 1]]) for i in range(700)]).encode()
assert len(H.sites()) == 700 and len(H.sites()) == 700 and len(n) == 1 and n[0].startswith("https://data.unesco.org/"), "asked once a day"
H._kept[0] = 0
feeds.get = lambda url, **k: b"[]"
assert len(H.sites()) == 700, "an old list is better than none"
stickers = open("stickers.js", encoding="utf-8").read()
assert all("\n %s:p(" % k in stickers or " %s:p(" % k in stickers for k, _ in H.LOOKS) and "relic:p(" in stickers
print("heritage: ok")
