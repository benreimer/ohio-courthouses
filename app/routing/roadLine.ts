// A road as a line on the map: how far a place is from it, the rest of it from a place on, and the
// same road with fewer points, so it can be kept.
import type {Point} from '../shared/types.ts';

// on a map as small as Ohio, a mile is about the same everywhere
const flat = ([lat, lng]: Point) => {
  const across = 69.17 * Math.cos((lat * Math.PI) / 180);
  return ([y, x]: Point) => [(x - lng) * across, (y - lat) * 69.05] as const;
};
type XY = readonly [x: number, y: number];
function toPart(a: XY, b: XY): number {
  // miles from [0, 0] to the closest spot between a and b
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  const at = long ? Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / long ** 2)) : 0;
  return Math.hypot(a[0] + at * dx, a[1] + at * dy);
}
// in a straight line, from the closest part of the road
export function milesOff(line: readonly Point[], at: Point): number {
  const place = flat(at);
  let off = Infinity;
  for (let i = 1; i < line.length; i++)
    off = Math.min(off, toPart(place(line[i - 1]!), place(line[i]!)));
  return off;
}
// The rest of a road from where it is closest to a place, once it is a mile away. Closer than that
// it can still go around the block before it gets there.
export function roadFrom(line: readonly Point[], at: Point): Point[] {
  const place = flat(at);
  let [closest, next] = [Infinity, line.length];
  for (let i = 1; i < line.length; i++) {
    const off = toPart(place(line[i - 1]!), place(line[i]!));
    if (off <= closest) [closest, next] = [off, i];
  }
  while (next < line.length && Math.hypot(...place(line[next]!)) < 1) next++;
  return [at, ...line.slice(next)];
}
export function thinned(line: readonly Point[], miles = 0.1): Point[] {
  // The same road with only the points that matter: none that is left out is farther than that
  // from what stays
  const keep = new Set([0, line.length - 1]);
  const parts: [number, number][] = [[0, line.length - 1]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [from, to] = part;
    let worst = 0;
    let off = miles;
    for (let i = from + 1; i < to; i++) {
      const place = flat(line[i]!);
      const d = toPart(place(line[from]!), place(line[to]!));
      if (d > off) [worst, off] = [i, d];
    }
    if (!worst) continue;
    keep.add(worst);
    parts.push([from, worst], [worst, to]);
  }
  return line
    .filter((_, i) => keep.has(i))
    .map(([lat, lng]): Point => [+lat.toFixed(4), +lng.toFixed(4)]);
}
