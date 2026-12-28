"""Turn counties.txt into counties.json for the tracker page, checking it on the way.

Each input line is fips|county|seat|state area (1e10 sq ft)|rings, where a ring is
"lng,lat lng,lat ..." with west longitudes written without the minus sign.
"""
import json
import math
import pathlib
import sys

here = pathlib.Path(__file__).parent
FT2 = 0.3048 ** 2


def signed(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def area_e10_ft2(ring):
    lat = sum(p[1] for p in ring) / len(ring)
    ky = 111_132.0
    kx = 111_320.0 * math.cos(math.radians(lat))
    return abs(signed(ring)) * kx * ky / FT2 / 1e10


def centroid(ring):
    a = signed(ring)
    cx = cy = 0
    for p, q in zip(ring, ring[1:] + ring[:1]):
        k = p[0] * q[1] - q[0] * p[1]
        cx += (p[0] + q[0]) * k
        cy += (p[1] + q[1]) * k
    return cx / (6 * a), cy / (6 * a)


rows, bad = [], []
points = {}
for line in (here / "counties.txt").read_text().splitlines():
    fips, name, seat, want, rings = line.split("|")
    rings = [[(-float(x), float(y)) for x, y in (p.split(",") for p in r.split())] for r in rings.split(";")]
    got = area_e10_ft2(rings[0])
    off = got / float(want) - 1
    if abs(off) > 0.02:
        bad.append(f"{name}: {off:+.1%}")
    for p in rings[0]:
        points.setdefault(p, set()).add(name)
    cx, cy = centroid(rings[0])
    rows.append({"fips": fips, "county": name, "seat": seat, "center": [round(cx, 3), round(cy, 3)], "rings": rings})

alone = sum(1 for s in points.values() if len(s) == 1)
print(len(rows), "counties;", len(points), "points,", alone, "used by one county only")
print("fips in order:", [r["fips"] for r in rows] == [str(39001 + 2 * i) for i in range(88)])
print("names in order:", [r["county"] for r in rows] == sorted(r["county"] for r in rows))
print("more than 2% off the state's area:", bad or "none")
if len(rows) != 88:
    sys.exit("expected 88 counties")

out = "[\n" + ",\n".join(json.dumps(r, separators=(",", ":")) for r in rows) + "\n]\n"
(here.parent / "docs").mkdir(exist_ok=True)
(here.parent / "docs" / "counties.json").write_text(out)
print("counties.json", len(out), "bytes")
