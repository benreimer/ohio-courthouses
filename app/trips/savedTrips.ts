// The rules of a trip someone has saved: what is written down, what counts since then, and which
// ones from the phone still make sense.
// It holds a copy of the stops, so an update that improves the pre-built trips never
// changes one that is under way.
import {isStamp, today} from '../shared/dates.ts';
import {isTripId, newTripId, placeIn, type PlaceId, type TripId} from '../shared/ids.ts';
import {tidyName} from '../shared/names.ts';
import type {Place} from '../places/places.ts';
import {readTrip} from './trips.ts';
import type {SavedTrip, Sites, State, Trip, Unchecked} from '../shared/types.ts';

const day = (savedAt: string) => today(new Date(savedAt));
export function newSavedTrip(
  {trip, from, name, places}: {trip: Trip; from: PlaceId; name: string; places: readonly Place[]},
  now = new Date(),
): SavedTrip {
  const savedAt = now.toISOString();
  const on = new Set(trip.stops.map(s => s[0]));
  const already = places.filter(p => on.has(p.id) && p.last >= day(savedAt)).map(p => p.id);
  return {...trip, id: newTripId(), name, from, savedAt, updatedAt: savedAt, already};
}
// by the date of the visit, not when it was typed in
export const visitedSince = ({savedAt, already}: SavedTrip, place: Pick<Place, 'id' | 'last'>) =>
  place.last >= day(savedAt) && !already.includes(place.id);

function cleanSavedTrip(saved: unknown, by: Sites): SavedTrip | null {
  const trip = readTrip(saved, by);
  const {from, savedAt, updatedAt, already} = (saved ?? {}) as Unchecked<SavedTrip>;
  if (!trip || !isTripId(trip.id) || !isStamp(savedAt)) return null;
  const real = (id: unknown): id is PlaceId => !!placeIn(id, by);
  const start = trip.stops.find(s => s[0] === from) ?? trip.stops[0]!;
  return {
    ...trip,
    id: trip.id,
    name: tidyName(trip.name),
    from: start[0],
    savedAt,
    updatedAt: isStamp(updatedAt) ? updatedAt : savedAt, // it wasn't kept before 1.6.0
    already: Array.isArray(already) ? already.filter(real) : [],
  };
}
export const cleanSavedTrips = (rows: readonly unknown[], by: Sites): Map<TripId, SavedTrip> =>
  new Map(
    rows.flatMap(row => {
      const trip = cleanSavedTrip(row, by);
      return trip ? [[trip.id, trip]] : [];
    }),
  );
// How many the last backup doesn't have as they are now.
export const tripsNotKept = ({
  savedTrips,
  tripsBackup,
}: Pick<State, 'savedTrips' | 'tripsBackup'>) =>
  [...savedTrips.values()].filter(t => t.updatedAt > tripsBackup).length;
