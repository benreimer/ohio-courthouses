// The rules of a trip someone has saved: what is written down, what counts since then, and which
// ones from the phone still make sense.
// It holds a copy of the stops, so an update that improves the pre-built trips never
// changes one that is under way.
import {isStamp, today} from './dates.ts';
import {countyIn, isTripId, newTripId, type CountyCode, type TripId} from './ids.ts';
import {tidyName} from './names.ts';
import type {Place} from './places.ts';
import {readTrip} from './trips.ts';
import type {Codes, SavedTrip, Trip, Unchecked} from './types.ts';

const day = (savedAt: string) => today(new Date(savedAt));
export function newSavedTrip(
  {
    trip,
    from,
    name,
    places,
  }: {trip: Trip; from: CountyCode; name: string; places: readonly Place[]},
  now = new Date(),
): SavedTrip {
  const savedAt = now.toISOString();
  const on = new Set(trip.stops.map(s => s[0]));
  const already = places.filter(p => on.has(p.id) && p.last >= day(savedAt)).map(p => p.id);
  return {...trip, id: newTripId(), name, from, savedAt, already};
}
// by the date of the visit, not when it was typed in
export const visitedSince = ({savedAt, already}: SavedTrip, place: Pick<Place, 'id' | 'last'>) =>
  place.last >= day(savedAt) && !already.includes(place.id);

function cleanSavedTrip(saved: unknown, by: Codes): SavedTrip | null {
  const trip = readTrip(saved, by);
  const {from, savedAt, already} = (saved ?? {}) as Unchecked<SavedTrip>;
  if (!trip || !isTripId(trip.id) || !isStamp(savedAt)) return null;
  const real = (code: unknown): code is CountyCode => !!countyIn(code, by);
  const start = trip.stops.find(s => s[0] === from) ?? trip.stops[0]!;
  return {
    ...trip,
    id: trip.id,
    name: tidyName(trip.name),
    from: start[0],
    savedAt,
    already: Array.isArray(already) ? already.filter(real) : [],
  };
}
export const cleanSavedTrips = (rows: readonly unknown[], by: Codes): Map<TripId, SavedTrip> =>
  new Map(
    rows.flatMap(row => {
      const trip = cleanSavedTrip(row, by);
      return trip ? [[trip.id, trip]] : [];
    }),
  );
