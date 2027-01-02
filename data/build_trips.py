"""Turn trips.txt into trips.json and check it against counties.json."""
import json, pathlib, sys
here = pathlib.Path(__file__).parent
codes = {c["county"]: c["fips"] for c in json.loads((here.parent / "app/public/counties.json").read_text())}
trips, bad = [], []
for line in (here / "trips.txt").read_text().splitlines():
    if not line or line.startswith("#"):
        continue
    f = [x.strip() for x in line.lstrip("> ").split("|")]
    if line.startswith(">"):
        trips.append({"id": f[0], "name": f[1], "hours": [float(f[2]), float(f[3])], **({"days": int(f[4])} if f[4] else {}), "stops": []})
    elif f[0] not in codes:
        bad.append(f"{f[0]} is not a county")
    else:
        trips[-1]["stops"].append([codes[f[0]], float(f[1]), int(f[2])])
for t in trips:
    stops = [s[0] for s in t["stops"]]
    if len(set(stops)) != len(stops):
        bad.append(f"{t['name']}: a county is in it twice")
    hours = sum(s[2] for s in t["stops"]) / 60
    if abs(hours - t["hours"][1]) > .6:
        bad.append(f"{t['name']}: the drives add up to {hours:.1f} hours, not {t['hours'][1]}")
if sorted(s[0] for t in trips[1:] for s in t["stops"]) != sorted(codes.values()):
    bad.append("the regions don't cover every county once")
if bad:
    sys.exit("\n".join(bad))
(here.parent / "app/public/trips.json").write_text("[\n" + ",\n".join(json.dumps(t, separators=(",", ":")) for t in trips) + "\n]\n")
print(len(trips), "trips")
