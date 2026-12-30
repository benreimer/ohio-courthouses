// The rules of a trip someone has saved: what is written down, what counts since then, and which
// ones from the phone still make sense.
// It holds a copy of the stops, so an update that improves the pre-built trips never
// changes one that is under way.
import {isStamp, today} from './dates.ts';
import {countyIn, isTripId, newTripId, type CountyCode, type TripId} from './ids.ts';
import {tidyName} from './names.ts';
import type {Place} from './places.ts';
import type {Codes, SavedTrip, Trip} from './types.ts';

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

const isNumber = (n: unknown): n is number => Number.isFinite(n) && (n as number) >= 0;
const isPair = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every(isNumber);
function cleanSavedTrip(saved: unknown, by: Codes): SavedTrip | null {
  const {id, name, hours, days, stops, from, savedAt, already} = (saved ??
    {}) as Partial<SavedTrip>;
  const real = (code: unknown) => !!countyIn(code, by);
  const isStop = (s: unknown) => Array.isArray(s) && real(s[0]) && isPair(s.slice(1));
  if (
    !isTripId(id) ||
    typeof name !== 'string' ||
    !tidyName(name) ||
    !isStamp(savedAt) ||
    !hours ||
    !isPair(hours) ||
    !Array.isArray(stops) ||
    !stops.length ||
    !stops.every(isStop)
  )
    return null;
  const start = stops.find(s => s[0] === from) ?? stops[0]!;
  return {
    id,
    name: tidyName(name),
    hours,
    ...(isNumber(days) ? {days} : {}),
    stops,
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
