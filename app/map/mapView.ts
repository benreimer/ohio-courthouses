// The map's sums: where each place goes on the map, and which part of the map is in view. No screen
// in here, so tests/unit can check it directly.
// The map is W units wide and H tall, however big it is on the screen.
import type {CountyCode} from '../shared/ids.ts';
import type {County, Start} from '../shared/types.ts';
export type XY = readonly [x: number, y: number];
// a county. middle: where its name goes. centre: of the box around it
export type Area = {
  id: CountyCode;
  name: string;
  outline: string;
  middle: XY;
  centre: XY;
};
export type Chart = {
  H: number;
  areas: Area[];
  toMap(lat: number, lng: number): XY;
  toPlace(x: number, y: number): [lat: number, lng: number];
};
// how far it is zoomed in, and how far it is moved after that
export type View = Readonly<{k: number; x: number; y: number}>;
export const W = 1000;
export const HOME: View = {k: 1, x: 0, y: 0};
const FARTHEST = 8;
const r = Math.PI / 180;
export const tenth = (n: number) => n.toFixed(1);
export const classes = (...all: (string | false)[]) => all.filter(Boolean).join(' ') || undefined;

export function chart(counties: readonly County[]): Chart {
  const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * r) / 2)) / r;
  const all = counties.flatMap(c => c.rings.flat());
  const lngs = all.map(p => p[0]);
  const lats = all.map(p => merc(p[1]));
  const west = Math.min(...lngs);
  const north = Math.max(...lats);
  const edge = 6;
  const s = (W - 2 * edge) / (Math.max(...lngs) - west);
  const toMap = (lat: number, lng: number): XY => [
    edge + (lng - west) * s,
    edge + (north - merc(lat)) * s,
  ];
  const toPlace = (x: number, y: number): [number, number] => [
    ((Math.atan(Math.exp((north - (y - edge) / s) * r)) - Math.PI / 4) * 2) / r,
    west + (x - edge) / s,
  ];
  const areas = counties.map(c => {
    const rings = c.rings.map(ring => ring.map(([lng, lat]) => toMap(lat, lng)));
    const xs = rings.flat().map(p => p[0]);
    const ys = rings.flat().map(p => p[1]);
    const half = (n: number[]) => (Math.min(...n) + Math.max(...n)) / 2;
    return {
      id: c.fips,
      name: c.county,
      outline: rings.map(path).join(''),
      middle: toMap(c.center[1], c.center[0]),
      centre: [half(xs), half(ys)] as const,
    };
  });
  return {H: Math.round((north - Math.min(...lats)) * s + 2 * edge), areas, toMap, toPlace};
}
const drawn = (points: readonly XY[]) =>
  'M' + points.map(p => tenth(p[0]) + ' ' + tenth(p[1])).join('L');
// around a mark, far enough out to see it
export const ringOf = ([x, y]: XY, r: number) =>
  `M${tenth(x - r)} ${tenth(y)}a${tenth(r)} ${tenth(r)} 0 1 0 ${tenth(2 * r)} 0a${tenth(r)} ${tenth(r)} 0 1 0 ${tenth(-2 * r)} 0Z`;
// all the way around, and from one end to the other
export const path = (points: readonly XY[]) => (points.length ? drawn(points) + 'Z' : '');
export const openPath = (points: readonly XY[]) => (points.length ? drawn(points) : '');

/* ---------- what is in view ---------- */
// the map always fills its frame
const held = (k: number, x: number, y: number, H: number): View => ({
  k,
  x: Math.min(0, Math.max(W * (1 - k), x)),
  y: Math.min(0, Math.max(H * (1 - k), y)),
});
export const shifted = (v: View, dx: number, dy: number, H: number) =>
  held(v.k, v.x + dx, v.y + dy, H);
export function zoomed(v: View, to: number, [x, y]: XY, H: number): View {
  // around a point, which stays where it is
  const k = Math.min(FARTHEST, Math.max(1, to));
  return held(k, x - ((x - v.x) * k) / v.k, y - ((y - v.y) * k) / v.k, H);
}
export function pinched(v: View, was: readonly [XY, XY], now: readonly [XY, XY], H: number): View {
  const apart = ([a, b]: readonly [XY, XY]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const between = ([a, b]: readonly [XY, XY]): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const p = between(was);
  const q = between(now);
  // closer than that, the sum goes wild
  return apart(was) > 10
    ? shifted(zoomed(v, (v.k * apart(now)) / apart(was), p, H), q[0] - p[0], q[1] - p[1], H)
    : v;
}
export function fitted(points: readonly XY[], H: number, corner: XY = [0, 0]): View {
  // the part of them that is on the map, as large as it goes. corner: how much of the
  // bottom right to keep them out of
  const xs = points.map(p => p[0]);
  const ys = points.map(p => p[1]);
  const room = 24;
  const left = Math.max(0, Math.min(...xs) - room);
  const right = Math.min(W, Math.max(...xs) + room);
  const top = Math.max(0, Math.min(...ys) - room);
  const bottom = Math.min(H, Math.max(...ys) + room);
  if (!(right > left && bottom > top)) return HOME;
  const most = Math.min(FARTHEST, Math.max(1, Math.min(W / (right - left), H / (bottom - top))));
  const clear = ({k, x, y}: View) =>
    !points.some(p => p[0] * k + x > W - corner[0] && p[1] * k + y > H - corner[1]);
  for (let k = most; k > 1; k *= 0.97) {
    // in the middle if that works, or else pushed up or to the left, or else a little smaller
    const x = W / 2 - ((left + right) / 2) * k;
    const y = H / 2 - ((top + bottom) / 2) * k;
    const view = [
      held(k, x, y, H),
      held(k, x, -top * k, H),
      held(k, -left * k, y, H),
      held(k, -left * k, -top * k, H),
    ].find(clear);
    if (view) return view;
  }
  return HOME;
}

/* ---------- marks in the same town ---------- */
// Moves the ones that would cover each other apart, half the way each, until they touch. The closer
// the map is zoomed in, the less they have to move. And all of a mark stays on the map.
// gap: between two middles, in units of the map
export function apart(spots: readonly XY[], gap: number, H: number): XY[] {
  const inside = (n: number, most: number) => Math.min(most - gap / 2, Math.max(gap / 2, n));
  const at = spots.map(([x, y]) => ({x: inside(x, W), y: inside(y, H)}));
  // a few rounds, because moving one can bring it close to a third
  for (let round = 0; round < 12; round++) {
    let moved = false;
    at.forEach((a, i) => {
      for (const b of at.slice(i + 1)) {
        const far = Math.hypot(b.x - a.x, b.y - a.y);
        if (far >= gap - 0.001) continue;
        // at the very same spot, one goes up and the other down
        const [dx, dy] = far ? [(b.x - a.x) / far, (b.y - a.y) / far] : [0, 1];
        const push = (gap - far) / 2;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        moved = true;
      }
    });
    for (const a of at) [a.x, a.y] = [inside(a.x, W), inside(a.y, H)];
    if (!moved) break;
  }
  return at.map(({x, y}) => [x, y]);
}
// Which of them a finger may have meant: all that are close enough, the closest one first
export const inReach = <T extends {spot: XY}>(
  items: readonly T[],
  [x, y]: XY,
  reach: number,
): T[] =>
  items
    .map(item => ({item, far: Math.hypot(item.spot[0] - x, item.spot[1] - y)}))
    .filter(({far}) => far <= reach)
    .sort((a, b) => a.far - b.far)
    .map(({item}) => item);

/* ---------- near me ---------- */
export function circle(
  {toMap}: Pick<Chart, 'toMap'>,
  {lat, lng, miles}: Pick<Start, 'lat' | 'lng'> & {miles: number},
): XY[] {
  // every point that many miles away, on a round Earth
  const a = miles / 3958.8;
  const p = lat * r;
  return Array.from({length: 72}, (_, i) => {
    const t = i * 5 * r;
    const q = Math.asin(Math.sin(p) * Math.cos(a) + Math.cos(p) * Math.sin(a) * Math.cos(t));
    const [x, y] = toMap(
      q / r,
      lng +
        Math.atan2(
          Math.sin(t) * Math.sin(a) * Math.cos(p),
          Math.cos(a) - Math.sin(p) * Math.sin(q),
        ) /
          r,
    );
    return [+tenth(x), +tenth(y)]; // as drawn
  });
}
// there is room for the names of the counties. u: pixels to a map unit
export const namesFit = (u: number) => u >= 0.8;
// middle: of a county. spot: its courthouse
type Spots = Readonly<{middle: XY; spot: XY}>;
export function nameSpot(
  {middle, spot}: Spots,
  dotted: boolean,
  start: XY | null,
  u: number,
  up = 15,
  below = false,
): XY {
  // u: pixels to a map unit, so the gaps look the same at every size. up: how far above its dot.
  // below: there is a number of friends under it
  if (!dotted) return below ? [middle[0], middle[1] - 9 / u] : middle;
  const inTheWay =
    start &&
    Math.abs(spot[0] - start[0]) < 45 / u &&
    start[1] < spot[1] + 4 / u &&
    start[1] > spot[1] - 32 / u;
  return [spot[0], inTheWay ? start[1] - 18 / u : spot[1] - up / u];
}
// where the map stops, for a place that is off it
export const onEdge = ([x, y]: XY, H: number): XY => [
  Math.min(W, Math.max(0, x)),
  Math.min(H, Math.max(0, y)),
];
function edgeOf(inside: XY, outside: XY, H: number): XY {
  // where the line from one to the other crosses the edge. at: how far along that is
  const at = [W, H].map((most, i) => {
    const [from, to] = [inside[i]!, outside[i]!];
    return to < 0 ? from / (from - to) : to > most ? (most - from) / (to - from) : 1;
  });
  const first = Math.min(...at);
  return [0, 1].map(i => inside[i]! + (outside[i]! - inside[i]!) * first) as [number, number];
}
// where a road ends on the map: at the place itself, or else where the road runs off the map
export function roadEnd(place: XY, road: readonly XY[], H: number): XY {
  // road: from that end on
  const on = (p: XY) => onEdge(p, H).every((n, i) => n === p[i]);
  const first = road.findIndex(on);
  return on(place) || first < 1 ? onEdge(place, H) : edgeOf(road[first]!, road[first - 1]!, H);
}
// Where the letter goes that marks an end of a road: beside it, because the courthouse there has a
// number or a name of its own. Near the right edge there is only room on the other side.
export const markSpot = ([x, y]: XY, u: number): XY => [x + (x > W - 40 / u ? -20 : 20) / u, y];
// Where the number of friends goes: in place of the dot, or else in the middle of the county, and
// under its name once there is room for names.
export const friendsSpot = (
  {middle, spot}: Spots,
  {dotted, named}: {dotted: boolean; named: boolean},
  u: number,
): XY => (dotted ? spot : named ? [middle[0], middle[1] + 9 / u] : middle);
