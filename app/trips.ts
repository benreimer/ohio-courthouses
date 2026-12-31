// The rules of a trip: finding one, the order of its stops, the stop to start from, whether a trip
// is one the app has, and whether trips are on the screen at all.
import {milesBetween} from './distance.ts';
import {countyIn, isTripId, type CountyCode} from './ids.ts';
import {amount, cleanWay, isLeg} from './keptRoads.ts';
import type {
  Codes,
  County,
  Loop,
  OneWay,
  OpenTrip,
  SavedTrip,
  Showing,
  Start,
  State,
  Trip,
  Unchecked,
} from './types.ts';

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
  everyTrip(all).find(t => t.id === id);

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
export const sumOf = ({stops, way}: Pick<Trip, 'stops' | 'way'>) =>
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
export function readTrip(saved: unknown, by: Codes): Trip | null {
  const {id, name, stops, way, hours, days} = (saved ?? {}) as Unchecked<
    Omit<Loop, 'way'> & OneWay
  >;
  const isStop = (s: unknown): s is Trip['stops'][number] =>
    Array.isArray(s) && !!countyIn(s[0], by) && isLeg(s.slice(1));
  if (typeof id !== 'string' || typeof name !== 'string' || !name.trim()) return null;
  if (!Array.isArray(stops) || !stops.length || !stops.every(isStop)) return null;
  const trip = {id, name, stops};
  if (way !== undefined) {
    const road = cleanWay(way);
    return road && {...trip, way: road};
  }
  return isLeg(hours) ? {...trip, hours, ...(amount(days) ? {days} : {})} : null;
}
// whether one of the trip screens is on
const TRIP_SCREENS: Record<Showing['what'], boolean> = {
  ohio: false,
  near: false,
  trips: true,
  route: true,
  trip: true,
};
export const onTrips = ({what}: Showing) => TRIP_SCREENS[what];
// open at the same stop
export const sameTrip = (a: OpenTrip | null, b: OpenTrip | null) =>
  a?.id === b?.id && a?.from === b?.from;
