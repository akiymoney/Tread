"""What Trae remembers from the driver's own trips (memory.js). It lives on the phone; here are only the two sentences, so he can say them in his own voice. Nobody is told what he remembers."""
ALWAYS = [
    {"id": "known", "key": "known", "short": "", "risk": False, "low": True, "once": 144, "soon": 0, "say": {
        "en": "I know this road by now. The time is from your own drives.", "de": "Diese Strecke kenne ich inzwischen. Die Zeit kommt von deinen eigenen Fahrten.", "fr": "Je connais cette route maintenant. Le temps vient de vos propres trajets.", "es": "Ya conozco este camino. El tiempo sale de sus propios viajes.", "zh": "这条路我已经熟了。时间来自您自己的行程。"}},
    {"id": "slow", "key": "slow", "short": "Usually slow", "risk": False, "once": 0, "soon": 3400, "say": {
        "en": "It usually slows down here at this hour{d}.", "de": "Um diese Zeit wird es hier meistens langsam{d}.", "fr": "À cette heure, ça ralentit souvent ici{d}.", "es": "A esta hora suele ir lento{d}.", "zh": "{d}这个时间通常比较慢。"}},
]
