"""Weather that is dangerous on the road, right now, from the US National Weather Service. Free for any purpose, no key.
Only warnings with their exact shape on the map. One question for the whole country, so nobody learns where a driver is."""
import re
from datetime import datetime
from urllib.parse import quote

from . import get_json

EVERY, OLD = 144, 900
POINTS = 55
KINDS = {
    "Tornado Warning": ("tornado", "Tornado warning", {
        "en": "Careful. Tornado warning{d}. A solid building is safer than the car.", "de": "Vorsicht. Tornadowarnung{d}. Ein festes Gebäude ist sicherer als das Auto.",
        "fr": "Attention. Alerte tornade{d}. Un bâtiment solide est plus sûr que la voiture.", "es": "Cuidado. Aviso de tornado{d}. Un edificio sólido es más seguro que el coche.", "zh": "小心，{d}有龙卷风警报。坚固的建筑比车里安全。"}),
    "Flash Flood Warning": ("flash", "Flash flood warning", {
        "en": "Flash flood warning{d}. Never drive into water on the road.", "de": "Sturzflutwarnung{d}. Niemals in Wasser auf der Straße fahren.",
        "fr": "Alerte crue soudaine{d}. Ne roulez jamais dans l’eau.", "es": "Aviso de inundación repentina{d}. Nunca conduzca por agua en la carretera.", "zh": "{d}有山洪警报。切勿驶入积水路面。"}),
    "Flood Warning": ("flood", "Flood warning", {
        "en": "Flood warning{d}. If water covers the road, turn around.", "de": "Hochwasserwarnung{d}. Steht Wasser auf der Straße, bitte umkehren.",
        "fr": "Alerte inondation{d}. Si l’eau couvre la route, faites demi-tour.", "es": "Aviso de inundación{d}. Si el agua cubre la carretera, dé la vuelta.", "zh": "{d}有洪水警报。如果路面被水淹没，请掉头。"}),
    "Severe Thunderstorm Warning": ("storm", "Severe storm warning", {
        "en": "Severe thunderstorm warning{d}. Expect strong wind or hail.", "de": "Schwere Gewitter gemeldet{d}. Mit Sturm oder Hagel rechnen.",
        "fr": "Alerte orage violent{d}. Attendez-vous à du vent fort ou de la grêle.", "es": "Aviso de tormenta fuerte{d}. Puede haber viento fuerte o granizo.", "zh": "{d}有强雷暴警报。可能有大风或冰雹。"}),
    "Snow Squall Warning": ("snow", "Snow squall warning", {
        "en": "Snow squall warning{d}. The view can vanish within seconds.", "de": "Schneeböen gemeldet{d}. Die Sicht kann in Sekunden weg sein.",
        "fr": "Alerte bourrasque de neige{d}. La vue peut disparaître en quelques secondes.", "es": "Aviso de ráfagas de nieve{d}. La visión puede desaparecer en segundos.", "zh": "{d}有暴雪警报。能见度可能在几秒内消失。"}),
    "Dust Storm Warning": ("dust", "Dust storm warning", {
        "en": "Dust storm warning{d}. The view can vanish within seconds.", "de": "Staubsturm gemeldet{d}. Die Sicht kann in Sekunden weg sein.",
        "fr": "Alerte tempête de poussière{d}. La vue peut disparaître en quelques secondes.", "es": "Aviso de tormenta de polvo{d}. La visión puede desaparecer en segundos.", "zh": "{d}有沙尘暴警报。能见度可能在几秒内消失。"}),
}
URL = "https://api.weather.gov/alerts/active?status=actual&event=" + quote(",".join(KINDS), safe=",")


def read(f):
    """One warning -> what a phone needs, once for each shape."""
    try:
        p, g = f["properties"], f["geometry"]
        kind, short, say = KINDS[p["event"]]
        until = datetime.fromisoformat(p.get("ends") or p["expires"]).timestamp()
        shapes = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"] if g["type"] == "MultiPolygon" else []
        if p.get("messageType") == "Cancel":
            return []
        own = re.search(r"\.(\w{4}\.(\w\w)\.W\.\d{4})\.", " ".join(p.get("parameters", {}).get("VTEC", [])))     # the number of the event: the same through every update
        river = bool(own) and own[2] == "FL"                # a river over its banks can stay so for weeks: once a day is enough
        out = []
        for n, s in enumerate(shapes):
            step = max(1, -(-len(s[0]) // POINTS))
            area = [[round(float(y), 4), round(float(x), 4)] for x, y, *_ in s[0][::step]]
            if len(area) >= 3:
                out.append({"id": "%s-%s-%d" % (kind, p["id"].rsplit(":", 1)[-1][-21:], n), "key": own[1] if own else "%s %.1f %.1f" % (kind, *area[0]), "say": say, "short": short, "area": area, "risk": True, "until": until, "once": 21 if river else 0})
        return out
    except (KeyError, TypeError, ValueError, IndexError, AttributeError):
        return []


def load():
    return [i for f in get_json(URL, headers={"Accept": "application/geo+json"})["features"] for i in read(f)]
