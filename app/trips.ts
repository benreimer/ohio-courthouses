// The rules of a trip: finding one, the order of its stops, the stop to start from, and
// whether a trip is one the app has.
import {milesBetween} from './distance.ts';
import {countyIn, isTripId, type CountyCode} from './ids.ts';
import {cleanWay} from './routes.ts';
import type {Codes, County, OpenTrip, SavedTrip, Start, State, Trip, Unchecked} from './types.ts';

type AllTrips = Pick<State, 'trips' | 'savedTrips' | 'custom'>;
export const everyTrip = ({trips, savedTrips, custom}: AllTrips): Trip[] => [
  ...trips,
  ...savedTrips.values(),
  ...(custom ? [custom] : []),
];
export const savedTripOf = (
  {savedTrips}: Pick<AllTrips, 'savedTrips'>,
  id: string,
): SavedTrip | undefined => (isTripId(id) ? savedTrips.get(id) : undefined);
export const tripOf = (all: AllTrips, id: string): Trip | undefined =>
  savedTripOf(all, id) ?? [...all.trips, all.custom].find(t => t?.id === id) ?? undefined;

// The drive is the one from the stop before. For stop 1 that is the way back, or the way there on
// a trip that runs one way
export type Stop = {id: CountyCode; n: number; miles: number; minutes: number};
export function stopsOf({stops, from: usual, way}: Trip, from: string | undefined = usual): Stop[] {
  // from: the first stop, or as the trip has it. One way, it can only be the first one
  const start = way
    ? 0
    : Math.max(
        0,
        stops.findIndex(s => s[0] === from),
      );
  const at = (i: number) => stops[(start + i + stops.length) % stops.length]!;
  const before = (i: number) => (way && !i ? way.first : (at(i - 1).slice(1) as [number, number]));
  return stops.map((_, i) => {
    const [miles, minutes] = before(i);
    return {id: at(i)[0], n: i + 1, miles, minutes};
  });
}
// the whole drive
export const sumOf = ({stops, way}: Trip) =>
  stops.reduce<readonly [miles: number, minutes: number]>(
    ([miles, minutes], [, m, min]) => [miles + m, minutes + min],
    way?.first ?? [0, 0],
  );
export function closestStop(
  {stops}: Trip,
  counties: readonly County[],
  {lat, lng}: Pick<Start, 'lat' | 'lng'>,
): CountyCode {
  const at = new Map(counties.map(c => [c.fips, c.main.at]));
  const far = (id: CountyCode) => milesBetween(lat, lng, ...at.get(id)!);
  return stops.map(s => s[0]).reduce((a, b) => (far(b) < far(a) ? b : a));
}
export function cleanTrip(v: unknown, trips: readonly Trip[]): OpenTrip | null {
  // a saved trip, if the app still has it
  const {id, from} = (v ?? {}) as Partial<OpenTrip>;
  const trip = trips.find(t => t.id === id);
  return trip
    ? {
        id: trip.id,
        from: trip.stops.some(s => s[0] === from) ? from! : (trip.from ?? trip.stops[0]![0]),
      }
    : null;
}
// a trip the phone has kept, if it all makes sense
const amount = (n: unknown): n is number => Number.isFinite(n) && (n as number) >= 0;
const isPair = (x: unknown): x is [number, number] =>
  Array.isArray(x) && x.length === 2 && x.every(amount);
export function readTrip(saved: unknown, by: Codes): Trip | null {
  const {id, name, hours, days, stops, way} = (saved ?? {}) as Unchecked<Trip>;
  const isStop = (s: unknown): s is Trip['stops'][number] =>
    Array.isArray(s) && !!countyIn(s[0], by) && isPair(s.slice(1));
  const road = cleanWay(way);
  return typeof id === 'string' &&
    typeof name === 'string' &&
    name.trim() &&
    isPair(hours) &&
    Array.isArray(stops) &&
    stops.length &&
    stops.every(isStop) &&
    (road || way === undefined)
    ? {id, name, hours, ...(amount(days) ? {days} : {}), stops, ...(road ? {way: road} : {})}
    : null;
}
// open at the same stop
export const sameTrip = (a: OpenTrip | null, b: OpenTrip | null) =>
  a?.id === b?.id && a?.from === b?.from;
