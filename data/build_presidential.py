"""Turn presidential.txt into presidential.json, and check it. The county comes from the position."""
import json, pathlib, sys
here = pathlib.Path(__file__).parent
counties = json.loads((here.parent / "app/public/counties.json").read_text())
NAMES = "id name town president street city zip at source google web text open".split()
def inside(pt, rings):
    y, x = pt; hit = False
    for r in rings:
        for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: hit = not hit
    return hit
bad, out = [], []
for line in (here / "presidential.txt").read_text().splitlines():
    if not line or line.startswith("#"): continue
    f = line.split("|")
    if len(f) != len(NAMES): sys.exit(f"{len(f)} parts in place of {len(NAMES)}: {line}")
    r = dict(zip(NAMES, f))
    at = [float(v) for v in r["at"].split(",")]
    of = [c["fips"] for c in counties if inside(at, c["rings"])]
    if len(of) != 1: bad.append(f"{r['id']} is in {len(of)} counties"); continue
    if not all(r.values()): bad.append(f"{r['id']} has an empty part")
    out.append({
        "id": r["id"], "in": of[0], "town": r["town"],
        "main": {"name": r["name"], "street": r["street"], "city": r["city"], "zip": r["zip"], "google": r["google"], "at": at},
        "about": {k: r[k] for k in ("president", "text", "open", "web")},
    })
if len({s["id"] for s in out}) != len(out): bad.append("an ID is there twice")
print(len(out), "presidential sites. Problems:", bad or "none")
if bad: sys.exit(1)
text = "[\n" + ",\n".join(json.dumps(s, ensure_ascii=False, separators=(",", ":")) for s in out) + "\n]\n"
(here.parent / "app/public/presidential.json").write_text(text)
print("presidential.json", len(text.encode()), "bytes")
