"""Print the links to open when the places are checked, every three months. README.md says what to look for."""
import json, math, pathlib
from urllib.parse import quote
here = pathlib.Path(__file__).parent
sites = [s for f in ["courthouses", "presidential"] for s in json.loads((here.parent / f"app/public/{f}.json").read_text())]
enc = lambda s: quote(s, safe="")
address = lambda b: f"{b['street']}, {b['city']}, OH {b['zip']}"
groups = lambda rows, n: [rows[i:i + n] for i in range(0, len(rows), n)]

print("GOOGLE MAPS: every address is the Statehouse, so only the IDs can lead to these buildings\n")
ids = [b for s in sites for b in [s["main"], *s.get("also", [])]]
for g in groups(ids, 10):
    *through, last = g
    here_ = enc("Ohio Statehouse")
    link = f"https://www.google.com/maps/dir/?api=1&travelmode=driving&destination={here_}&destination_place_id={last['google']}"
    if through:
        link += f"&waypoints={'%7C'.join(here_ for _ in through)}&waypoint_place_ids={'%7C'.join(b['google'] for b in through)}"
    print(*[address(b) for b in g], link, "", sep="\n")

print("APPLE MAPS: the same drive twice, by address and by pin. The miles should be the same\n")
def miles(a, b):
    p, q = math.radians(a[0]), math.radians(b[0])
    h = math.sin((q - p) / 2) ** 2 + math.cos(p) * math.cos(q) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 7917.6 * math.asin(math.sqrt(h))
# the nearest one next, because a mistake stands out more on a short drive
left = [s["main"] for s in sites]
order = [left.pop(0)]
while left:
    order.append(left.pop(left.index(min(left, key=lambda b: miles(b["at"], order[-1]["at"])))))
def apple(places):
    start, *through, last = map(enc, places)
    return f"https://maps.apple.com/directions?mode=driving&source={start}&destination={last}" + "".join(f"&waypoint={p}" for p in through)
for g in groups(order, 11):
    print(*[address(b) for b in g], sep="\n")
    print("by address:", apple([address(b) for b in g]))
    print("by pin:", apple(["{},{}".format(*b["at"]) for b in g]), "\n")

print("WEBSITES of the presidential sites\n")
for s in sites:
    if "about" in s:
        print(s["main"]["name"], s["about"]["web"], sep="\n")
