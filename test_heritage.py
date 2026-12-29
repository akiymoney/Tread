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
T = """church|Cologne Cathedral|castle|Wartburg Castle|town|Hanseatic City of Lübeck|beach|Wadden Sea|church|Monastic Island of Reichenau|works|Zollverein Coal Mine Industrial Complex in Essen|mission|San Antonio Missions|peaks|Upper Middle Rhine Valley
columns|Museumsinsel (Museum Island), Berlin|peaks|Yellowstone National Park|monument|Auschwitz Birkenau German Nazi Concentration and Extermination Camp|castle|Kasbah of Algiers|bridge|Pont du Gard (Roman Aqueduct)|town|Taos Pueblo
monument|Bikini Atoll Nuclear Test Site|monument|Island of Gorée|monument|Kunta Kinteh Island and Related Sites|monument|Beaches of the D-Day Landings, Normandy, 1944|monument|Robben Island|monument|Valongo Wharf Archaeological Site
town|Historic Villages of Korea: Hahoe and Yangdong|tower|Cordouan Lighthouse|bridge|Ironbridge Gorge|bridge|The Forth Bridge|town|Seventeenth-Century Canal Ring Area of Amsterdam inside the Singelgracht|columns|Historic Sanctuary of Machu Picchu|columns|Petra|relic|Stonehenge, Avebury and Associated Sites|castle|The Great Wall"""
T = T.replace("\n", "|").split("|")
for k, n in zip(T[::2], T[1::2]):
    assert H.look_of(n, 1) == k, (n, H.look_of(n, 1))
for n, k in {"Whale Sanctuary of El Vizcaino": "peaks", "Archipiélago de Revillagigedo": "beach", "Ancient and Primeval Beech Forests of the Carpathians and Other Regions of Europe": "forest"}.items():
    assert H.look_of(n, 2) == k, (n, H.look_of(n, 2))
assert H.look_of("Natural System of Wrangel Island Reserve", 2, 71) == "peaks", "no parasol in the ice"
P = lambda *L: json.dumps([{"name": n, "ref": r, "latitude": a, "longitude": b} for n, r, a, b in L])
prague = R("Historic Centre of Prague", [[14.55, 49.99], [14.42, 50.09]]) | {"components_list": P(("Průhonice Park", "616bis-002", 49.99, 14.55), ("Historic Centre of Prague", "616bis-001", 50.09, 14.42))}
assert H.read([prague])[0][2:] == [50.09, 14.42], "the city, not the park outside"
assert H.main_part("X", P(("A", "412-003", 1, 1), ("B", "412-001", 2, 2))) == (2, 2) and H.main_part("X", "broken") is None and H.main_part("X", None) is None
assert H.short("Palestine: Land of Olives and Vines – Cultural Landscape of Southern Jerusalem, Battir").endswith("Battir"), "a name is not cut into another one"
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
