// The rules of a custom trip: the courthouses near a road, the trip that comes from them, and
// which of what the phone kept still makes sense. roads.ts asks for the road itself.
import {closestTown, isNearOhio, milesBetween} from './distance.ts';
import type {Place} from './places.ts';
import type {End, OneWay, Point, Road, Route, Town, Trip, Unchecked, Way} from './types.ts';

// the id of the last one that was made, until it is saved under one of its own
export const CUSTOM = 'custom';
export const FARTHEST_OFF = 50;
const NAMED_WITHIN = 25; // miles from a town. A spot farther out isn't named after it
export const FIRST_ROUTE: Route = {from: null, to: null, miles: 10, unseen: false, road: null};
// nothing has been filled in, so there is nothing to clear
export const isFirstRoute = ({from, to, miles, unseen}: Route) =>
  !from && !to && miles === FIRST_ROUTE.miles && !unseen;
// how long each part of a drive is
export type Leg = [miles: number, minutes: number];
export type Drive = Road & {legs: Leg[]};
export type OnTheWay = Place & {off: number; mile: number};

/* ---------- its ends ---------- */
export const townEnd = ([town, lat, lng]: Town): End => ({lat, lng, town, spot: false});
export function spotEnd(towns: readonly Town[], {lat, lng}: {lat: number; lng: number}): End {
  const best = closestTown(towns, lat, lng);
  return {lat, lng, town: best && best.away <= NAMED_WITHIN ? best.town[0] : '', spot: true};
}
export const samePlace = (a: End | null, b: End | null) => a?.lat === b?.lat && a?.lng === b?.lng;
export type Ends = Pick<Route, 'from' | 'to'>;
export const sameEnds = (a: Ends, b: Ends) => samePlace(a.from, b.from) && samePlace(a.to, b.to);
// Whether an answer about one route is still wanted for what it is now. The road only depends on
// the two ends, and the trip through the stops on everything
export const stillAsked = (asked: Route, now: Route) =>
  asked.road ? asked === now : !now.road && sameEnds(asked, now);
export const tooClose = (a: End, b: End) => milesBetween(a.lat, a.lng, b.lat, b.lng) < 1;

/* ---------- along the road ---------- */
// on a map as small as Ohio, a mile is about the same everywhere
const flat = ([lat, lng]: Point) => {
  const across = 69.17 * Math.cos((lat * Math.PI) / 180);
  return ([y, x]: Point) => [(x - lng) * across, (y - lat) * 69.05] as const;
};
type XY = readonly [x: number, y: number];
function toPart(a: XY, b: XY) {
  // from [0, 0] to the closest spot between a and b. at: how far along that is, from 0 to 1
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  const at = long ? Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / long ** 2)) : 0;
  return {off: Math.hypot(a[0] + at * dx, a[1] + at * dy), at, long};
}
export function alongRoad({line, miles}: Pick<Road, 'line' | 'miles'>, at: Point) {
  // off: miles from the road, in a straight line. mile: how far along it that is
  const place = flat(at);
  let best = {off: Infinity, gone: 0};
  let gone = 0;
  for (let i = 1; i < line.length; i++) {
    const part = toPart(place(line[i - 1]!), place(line[i]!));
    if (part.off < best.off) best = {off: part.off, gone: gone + part.at * part.long};
    gone += part.long;
  }
  return {off: best.off, mile: gone ? (best.gone / gone) * miles : 0};
}
// The rest of a road from where it is closest to a place, once it is a mile away. Closer than that
// it can still go around the block before it gets there.
export function roadFrom(line: readonly Point[], at: Point): Point[] {
  const place = flat(at);
  let [closest, next] = [Infinity, line.length];
  for (let i = 1; i < line.length; i++) {
    const {off} = toPart(place(line[i - 1]!), place(line[i]!));
    if (off <= closest) [closest, next] = [off, i];
  }
  while (next < line.length && Math.hypot(...place(line[next]!)) < 1) next++;
  return [at, ...line.slice(next)];
}
export const onTheWay = (
  {road, miles, unseen}: Pick<Route, 'road' | 'miles' | 'unseen'>,
  places: readonly Place[],
): OnTheWay[] =>
  road
    ? places
        .map(p => ({...p, ...alongRoad(road, p.at)}))
        .filter(p => p.off <= miles && !(unseen && p.been))
        .sort((a, b) => a.mile - b.mile)
    : [];
export function thinned(line: readonly Point[], miles = 0.1): Point[] {
  // The same road with only the points that matter, so it can be kept: none that is left out is
  // farther than that from what stays
  const keep = new Set([0, line.length - 1]);
  const parts: [number, number][] = [[0, line.length - 1]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [from, to] = part;
    let worst = 0;
    let off = miles;
    for (let i = from + 1; i < to; i++) {
      const place = flat(line[i]!);
      const d = toPart(place(line[from]!), place(line[to]!)).off;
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

/* ---------- the trip ---------- */
export const customTrip = (
  {from, to}: {from: End; to: End},
  stops: readonly Pick<Place, 'id'>[],
  {legs: [first, ...rest], line}: Pick<Drive, 'legs' | 'line'>,
  name: string,
): OneWay => ({
  id: CUSTOM,
  name,
  stops: stops.map((p, i): Trip['stops'][number] => [p.id, ...rest[i]!]),
  way: {from, to, first: first!, line},
});

/* ---------- what the phone kept ---------- */
export const amount = (n: unknown): n is number => Number.isFinite(n) && (n as number) >= 0;
function cleanEnd(saved: unknown): End | null {
  const {lat, lng, town, spot} = (saved ?? {}) as Unchecked<End>;
  const at = {lat, lng};
  return isNearOhio(at)
    ? {lat: at.lat, lng: at.lng, town: typeof town === 'string' ? town : '', spot: spot === true}
    : null;
}
// anywhere, because a road between two places near Ohio can swing far from it
const isPoint = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isLine = (line: unknown): line is Point[] =>
  Array.isArray(line) && line.length > 1 && line.every(isPoint);
function cleanRoad(saved: unknown): Road | null {
  const {line, miles, minutes} = (saved ?? {}) as Unchecked<Road>;
  return isLine(line) && amount(miles) && amount(minutes) ? {line, miles, minutes} : null;
}
export function cleanRoute(saved: unknown): Route | null {
  if (!saved || typeof saved !== 'object') return null;
  const {from, to, miles, unseen, road} = saved as Unchecked<Route>;
  const ends = {from: cleanEnd(from), to: cleanEnd(to)};
  return {
    ...ends,
    miles:
      amount(miles) && miles >= 1 && miles <= FARTHEST_OFF ? Math.round(miles) : FIRST_ROUTE.miles,
    unseen: unseen === true,
    road: ends.from && ends.to ? cleanRoad(road) : null,
  };
}
export const isLeg = (x: unknown): x is Leg =>
  Array.isArray(x) && x.length === 2 && x.every(amount);
export function cleanWay(saved: unknown): Way | null {
  const {from, to, first, line} = (saved ?? {}) as Unchecked<Way>;
  const ends = {from: cleanEnd(from), to: cleanEnd(to)};
  return ends.from && ends.to && isLine(line) && isLeg(first)
    ? {from: ends.from, to: ends.to, first, line}
    : null;
}
