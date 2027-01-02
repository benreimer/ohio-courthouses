// The rules of a trip: finding one, the order of its stops, the stop to start from, whether a trip
// is one the app has, and whether trips are on the screen at all.
import {EVERYTHING} from '../places/lists.ts';
import {milesBetween} from '../places/distance.ts';
import {isTripId, placeIn, type PlaceId} from '../shared/ids.ts';
import {amount, cleanWay, isLeg} from '../routing/keptRoads.ts';
import type {
  ListId,
  Loop,
  OneWay,
  OpenTrip,
  SavedTrip,
  Showing,
  Site,
  Sites,
  Start,
  State,
  Trip,
  Unchecked,
} from '../shared/types.ts';

type AllTrips = Pick<State, 'trips' | 'savedTrips' | 'custom'>;
export const everyTrip = ({trips, savedTrips, custom}: AllTrips): Trip[] => [
  ...trips,
  ...savedTrips.values(),
  ...(custom ? [custom] : []),
];
// The ones on a list: every stop is. So a trip with places of two lists is only in Everything,
// which has them all
export const tripsOn = <T extends Trip>(list: ListId, trips: readonly T[], by: Sites): T[] =>
  trips.filter(({stops}) => {
    const known = stops.flatMap(([id]) => placeIn(id, by) ?? []);
    return known.length && (list === EVERYTHING || known.every(s => s.on.includes(list)));
  });
export const savedTripOf = (
  {savedTrips}: Pick<AllTrips, 'savedTrips'>,
  id: string,
): SavedTrip | undefined => (isTripId(id) ? savedTrips.get(id) : undefined);
export const tripOf = (all: AllTrips, id: string): Trip | undefined =>
  everyTrip(all).find(t => t.id === id);

// The drive is the one from the stop before. For stop 1 that is the way back, or the way there on
// a trip that runs one way
export type Stop = {id: PlaceId; n: number; miles: number; minutes: number};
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
  sites: readonly Site[],
  {lat, lng}: Pick<Start, 'lat' | 'lng'>,
): PlaceId {
  const at = new Map(sites.map(s => [s.id, s.main.at]));
  const far = (id: PlaceId) => milesBetween(lat, lng, ...at.get(id)!);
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
export function readTrip(saved: unknown, by: Sites): Trip | null {
  const {id, name, stops, way, hours, days} = (saved ?? {}) as Unchecked<
    Omit<Loop, 'way'> & OneWay
  >;
  const isStop = (s: unknown): s is Trip['stops'][number] =>
    Array.isArray(s) && !!placeIn(s[0], by) && isLeg(s.slice(1));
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
  start: false,
  ohio: false,
  near: false,
  trips: true,
  route: true,
  choices: true,
  trip: true,
};
export const onTrips = ({what}: Showing) => TRIP_SCREENS[what];
// open at the same stop
export const sameTrip = (a: OpenTrip | null, b: OpenTrip | null) =>
  a?.id === b?.id && a?.from === b?.from;
