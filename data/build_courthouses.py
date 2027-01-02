"""Turn courthouses.txt into courthouses.json and check it against counties.json."""
import json, pathlib, sys
here = pathlib.Path(__file__).parent
counties = json.loads((here.parent / "app/public/counties.json").read_text())
rows, cur = [], None
for line in (here / "courthouses.txt").read_text().splitlines():
    if not line or line.startswith("#"):
        continue
    f = line.lstrip("+").split("|")
    b = {"name": f[0], "street": f[1], "city": f[2], "zip": f[3], "built": f[4], "use": f[5]}
    if line.startswith("+"):
        cur.setdefault("also", []).append(b)
    else:
        county = b["name"]
        b["name"] = f[6] if len(f) > 6 and f[6] else f"{county} County Courthouse"
        cur = {"county": county, "main": b}
        rows.append(cur)
bad = []
if [r["county"] for r in rows] != [c["county"] for c in counties]:
    bad.append("county order differs")
for r, c in zip(rows, counties):
    r["fips"] = c["fips"]
    if r["main"]["city"] != c["seat"]:
        bad.append(f"{r['county']}: {r['main']['city']} is not the seat {c['seat']}")
    for b in [r["main"], *r.get("also", [])]:
        if not (b["street"] and len(b["zip"]) == 5 and b["zip"][:2] in ("43", "44", "45")):
            bad.append(f"{r['county']}: {b}")
        for k in [k for k, v in b.items() if not v]:
            del b[k]
# (3.5 miles because Portsmouth is long and thin, so its middle is well east of downtown)
# positions: every courthouse must fall inside its own county (or within a mile of the simplified outline) and near its seat
import math
def miles(a, b):
    p, q = math.radians(a[0]), math.radians(b[0])
    h = math.sin((q - p) / 2) ** 2 + math.cos(p) * math.cos(q) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 7917.6 * math.asin(math.sqrt(h))
def inside(pt, rings):
    y, x = pt; hit = False
    for r in rings:
        for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: hit = not hit
    return hit
points = {}
for line in (here / "points.txt").read_text().splitlines():
    if line and not line.startswith("#"):
        f = line.split("|"); points[f[0]] = [float(v) for v in f[1].split(",")]
towns = {}
for t in (here / "towns.txt").read_text().replace("\n", ";").split(";"):
    if t:
        n, a, b = t.rsplit(",", 2)
        if n in towns: bad.append("town twice: " + n)
        towns[n] = [float(a), float(b)]
if sorted(points) != sorted(r["county"] for r in rows): bad.append("points and counties differ")
ids = dict(l.split("|") for l in (here / "google-ids.txt").read_text().splitlines() if l and not l.startswith("#"))
for r in rows:
    for mark, b in [("", r["main"]), *(("+", b) for b in r.get("also", []))]:
        b["google"] = ids.pop(mark + r["county"], None)
        if not b["google"]: bad.append(f"no Google ID for {b['name']}, {r['county']}")
if ids: bad.append(f"Google IDs without a building: {ids}")
for r, c in zip(rows, counties):
    pt = r["main"]["at"] = points[r["county"]]
    if not inside(pt, c["rings"]): bad.append(f"{r['county']}: courthouse is outside the county")
    if c["seat"] in towns:
        d = miles(pt, towns[c["seat"]])
        if d > 3.5: bad.append(f"{r['county']}: courthouse is {d:.1f} miles from the middle of {c['seat']}")
    else: towns[c["seat"]] = [round(v, 3) for v in pt]
for n, pt in towns.items():
    if not any(inside(pt, c["rings"]) for c in counties): bad.append(f"{n} is outside Ohio")
towns = sorted([n, *p] for n, p in towns.items())
(here.parent / "app/public/towns.json").write_text("[\n" + ",\n".join(json.dumps(t, ensure_ascii=False, separators=(",", ":")) for t in towns) + "\n]\n")
print(len(towns), "towns")
print(len(rows), "counties;", sum(len(r.get("also", [])) for r in rows), "second buildings:", ", ".join(r["county"] for r in rows if "also" in r))
print("problems:", bad or "none")
if bad: sys.exit(1)
out = "[\n" + ",\n".join(json.dumps({k: r[k] for k in ("fips", "main", "also") if k in r}, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n"
(here.parent / "app/public/courthouses.json").write_text(out)
print("courthouses.json", len(out.encode()), "bytes")
