// What the app says about the trips someone has saved. No screen in here, so
// tests/unit can check it directly.
import {monthOf} from './dates.ts';
import {named, NAME_LENGTH, shortName} from './names.ts';
import {visitedSince} from './savedTrips.ts';
import {doneLine, nextOf, type OnTrip} from './tripView.ts';
import type {SavedTrip, State, Trip} from './types.ts';

export const newestFirst = (savedTrips: State['savedTrips']) =>
  [...savedTrips.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
export function suggestName(
  {name}: Pick<Trip, 'name'>,
  taken: readonly {name: string}[],
  now = new Date(),
): string {
  const dated = `${name}, ${monthOf(now)}`;
  const full = dated.length > NAME_LENGTH ? name : dated; // two long towns leave no room for it
  let n = 1;
  const next = () => {
    const end = n === 1 ? '' : ` (${n})`;
    return shortName(full, NAME_LENGTH - end.length) + end;
  };
  while (named(taken, next())) n++;
  return next();
}
export function progress(stops: readonly OnTrip[], trip: SavedTrip): string {
  const done = stops.filter(p => p.been);
  const since = done.filter(p => visitedSince(trip, p)).length;
  return doneLine(stops) + (done.length ? `, ${since || 'none'} since you saved it` : '');
}
export function upNext(stops: readonly OnTrip[]): string {
  const next = nextOf(stops);
  return next ? `Next stop: ${next.county} County, ${next.seat}` : 'Every stop visited';
}

export const ONLY_HERE = "Saved trips stay on this phone. They aren't in backups.";
export const TRIP_SAVED = 'Saved. You can find it under Your trips, in Plan a trip.';
export const NO_TRIP = "That trip isn't on this phone any more.";
export const nameTaken = (name: string) => `You already have a trip called ${name}.`;
export const removedTrip = (name: string) => `Removed ${name}. Your visits are unchanged.`;
