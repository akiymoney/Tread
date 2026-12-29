"""Airports that are running late right now, from the FAA (United States). Public, no key. Said only when the trip ends at that airport.
It is about the whole airport, never about one flight, and it never says that a flight will wait."""
import re
import xml.etree.ElementTree as ET

from . import get

EVERY, OLD = 233, 900
URL = "https://nasstatus.faa.gov/api/airport-status-information"
NEAR = 3400
AIRPORTS = {
    "ATL": ("Atlanta", 33.6407, -84.4277), "AUS": ("Austin", 30.1975, -97.6664), "BNA": ("Nashville", 36.1263, -86.6774), "BOS": ("Boston Logan", 42.3656, -71.0096), "BWI": ("Baltimore", 39.1774, -76.6684),
    "CLE": ("Cleveland", 41.4117, -81.8498), "CLT": ("Charlotte", 35.2144, -80.9473), "CVG": ("Cincinnati", 39.0533, -84.6630), "DAL": ("Dallas Love Field", 32.8471, -96.8518), "DCA": ("Reagan National", 38.8512, -77.0402),
    "DEN": ("Denver", 39.8561, -104.6737), "DFW": ("Dallas Fort Worth", 32.8998, -97.0403), "DTW": ("Detroit", 42.2162, -83.3554), "EWR": ("Newark", 40.6895, -74.1745), "FLL": ("Fort Lauderdale", 26.0742, -80.1506),
    "HNL": ("Honolulu", 21.3245, -157.9251), "HOU": ("Houston Hobby", 29.6459, -95.2769), "IAD": ("Washington Dulles", 38.9531, -77.4565), "IAH": ("Houston Bush", 29.9902, -95.3368), "IND": ("Indianapolis", 39.7169, -86.2956),
    "JFK": ("Kennedy", 40.6413, -73.7781), "LAS": ("Las Vegas", 36.0840, -115.1537), "LAX": ("Los Angeles", 33.9416, -118.4085), "LGA": ("LaGuardia", 40.7769, -73.8740), "MCI": ("Kansas City", 39.2976, -94.7139),
    "MCO": ("Orlando", 28.4312, -81.3081), "MDW": ("Chicago Midway", 41.7868, -87.7522), "MEM": ("Memphis", 35.0421, -89.9792), "MIA": ("Miami", 25.7959, -80.2870), "MSP": ("Minneapolis", 44.8848, -93.2223),
    "MSY": ("New Orleans", 29.9922, -90.2590), "OAK": ("Oakland", 37.7126, -122.2197), "ORD": ("Chicago O'Hare", 41.9742, -87.9073), "PBI": ("Palm Beach", 26.6857, -80.0928), "PDX": ("Portland", 45.5898, -122.5951),
    "PHL": ("Philadelphia", 39.8744, -75.2424), "PHX": ("Phoenix", 33.4352, -112.0101), "PIT": ("Pittsburgh", 40.4914, -80.2329), "RDU": ("Raleigh Durham", 35.8801, -78.7880), "SAN": ("San Diego", 32.7338, -117.1933),
    "SAT": ("San Antonio", 29.5312, -98.4683), "SEA": ("Seattle", 47.4502, -122.3088), "SFO": ("San Francisco", 37.6213, -122.3790), "SJC": ("San Jose", 37.3639, -121.9289), "SLC": ("Salt Lake City", 40.7899, -111.9791),
    "STL": ("St. Louis", 38.7499, -90.3748), "TEB": ("Teterboro", 40.8501, -74.0608), "TPA": ("Tampa", 27.9772, -82.5311),
}
WHY = (  # what the FAA writes -> how a person says it
    (r"thunder|tstm", ("thunderstorms", "Gewittern", "des orages", "tormentas", "雷暴")), (r"snow|ice|icing", ("snow and ice", "Schnee und Eis", "la neige et du verglas", "nieve y hielo", "冰雪")),
    (r"wind", ("wind", "Wind", "du vent", "viento", "大风")), (r"ceiling|visib|fog", ("poor visibility", "schlechter Sicht", "la mauvaise visibilité", "mala visibilidad", "能见度低")),
    (r"staff", ("staffing", "Personalmangel", "du manque de personnel", "falta de personal", "人手不足")), (r"runway|rwy", ("runway work", "Arbeiten an der Landebahn", "travaux sur la piste", "obras en la pista", "跑道原因")),
    (r"volume", ("heavy air traffic", "viel Flugverkehr", "du trafic aérien", "mucho tráfico aéreo", "航班繁忙")))
BECAUSE = (", because of %s", " wegen %s", " à cause de %s", " por %s", "，原因是%s")
SAY = {
    "stop": ("Flights to {a} are being held on the ground right now{r}.", "Flüge nach {a} werden gerade am Boden gehalten{r}.", "Les vols vers {a} sont retenus au sol en ce moment{r}.", "Los vuelos a {a} están retenidos en tierra ahora mismo{r}.", "飞往{a}的航班目前停飞{r}。"),
    "into": ("Flights into {a} are running about {t} late on average{r}.", "Flüge nach {a} sind im Schnitt etwa {t} verspätet{r}.", "Les vols vers {a} ont en moyenne {t} de retard{r}.", "Los vuelos a {a} llevan de media {t} de retraso{r}.", "飞往{a}的航班平均晚点约{t}{r}。"),
    "departure": ("Departures at {a} are running up to {t} late{r}.", "Abflüge in {a} sind bis zu {t} verspätet{r}.", "Les départs de {a} ont jusqu’à {t} de retard{r}.", "Las salidas de {a} llevan hasta {t} de retraso{r}.", "{a}的出发航班最多晚点{t}{r}。"),
    "arrival": ("Arrivals at {a} are running up to {t} late{r}.", "Ankünfte in {a} sind bis zu {t} verspätet{r}.", "Les arrivées à {a} ont jusqu’à {t} de retard{r}.", "Las llegadas a {a} llevan hasta {t} de retraso{r}.", "{a}的到达航班最多晚点{t}{r}。"),
}
LANG = ("en", "de", "fr", "es", "zh")


def minutes(t):
    h, m = re.search(r"(\d+)\s*hour", t or ""), re.search(r"(\d+)\s*min", t or "")
    return (int(h[1]) * 60 if h else 0) + (int(m[1]) if m else 0)


def spoken(n, l):
    h, m = divmod(n, 60)
    one = (("hour", "hours", "minute", "minutes"), ("Stunde", "Stunden", "Minute", "Minuten"), ("heure", "heures", "minute", "minutes"), ("hora", "horas", "minuto", "minutos"))
    if l == 4:
        return ("%d小时" % h if h else "") + ("%d分钟" % m if m else "")
    w = one[l]
    return " ".join(([("%d %s" % (h, w[h > 1]))] if h else []) + ([("%d %s" % (m, w[2 + (m > 1)]))] if m else []))


def item(code, kind, n, reason):
    if code not in AIRPORTS or kind != "stop" and n < 15:
        return None
    name, lat, lon = AIRPORTS[code]
    n = round(n / 5) * 5
    why = next((w for p, w in WHY if re.search(p, reason or "", re.I)), None)
    say = {l: SAY[kind][i].replace("{a}", name).replace("{t}", spoken(n, i)).replace("{r}", BECAUSE[i] % why[i] if why else "") for i, l in enumerate(LANG)}
    short = name + (": flights held" if kind == "stop" else ": flights +%s" % (("%d h %02d" % divmod(n, 60)) if n >= 60 else "%d min" % n))
    return {"id": "air-%s-%s-%d" % (code, kind, n), "key": "air-%s-%s" % (code, kind), "say": say, "short": short, "at": [lat, lon], "near": NEAR, "names": ["airport", code], "risk": False, "until": None, "once": 0}


def read(xml):
    if b"<!ENTITY" in xml:
        raise ValueError("not theirs")
    best = {}
    def keep(rank, code, *a):
        i = item(code, *a)
        if i and rank < best.get(code, (9,))[0]:
            best[code] = (rank, i)
    t = lambda e, k: (e.findtext(k) or "").strip()
    root = ET.fromstring(xml)
    for e in root.iter("Program"):                                      # a ground stop
        keep(0, t(e, "ARPT"), "stop", 0, t(e, "Reason"))
    for e in root.iter("Ground_Delay"):
        keep(1, t(e, "ARPT"), "into", minutes(t(e, "Avg")), t(e, "Reason"))
    for e in root.iter("Delay"):
        for d in e.iter("Arrival_Departure"):
            kind = d.get("Type", "").lower()
            if kind in ("departure", "arrival"):
                keep(2 if kind == "departure" else 3, t(e, "ARPT"), kind, minutes(t(d, "Max")), t(e, "Reason"))
    return [i for _, i in best.values()]                                # closures are left out: most are about one kind of plane, and the difference matters


def load():
    return read(get(URL, biggest=2_000_000))
