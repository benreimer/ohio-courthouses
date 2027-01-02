// What the app says about the trips someone has saved. No screen in here, so
// tests/unit can check it directly.
import {monthOf} from '../shared/dates.ts';
import {freeName, NAME_LENGTH} from '../shared/names.ts';
import {visitedSince} from './savedTrips.ts';
import {doneLine, driveLine, nextOf, type OnTrip} from './tripView.ts';
import {NO_TRIP, notSaved} from '../ui/troubleView.ts';
import type {NotSaved, OneWay, SavedTrip, Trip} from '../shared/types.ts';

export const newestFirst = (trips: readonly SavedTrip[]) =>
  trips.toSorted((a, b) => b.savedAt.localeCompare(a.savedAt));
export function suggestName(
  {name}: Pick<Trip, 'name'>,
  taken: readonly {name: string}[],
  now = new Date(),
): string {
  const dated = `${name}, ${monthOf(now)}`;
  // two long towns leave no room for the month
  return freeName(dated.length > NAME_LENGTH ? name : dated, taken);
}
export function progress(stops: readonly OnTrip[], trip: SavedTrip): string {
  const done = stops.filter(p => p.been);
  const since = done.filter(p => visitedSince(trip, p)).length;
  return doneLine(stops) + (done.length ? `, ${since || 'none'} since you saved it` : '');
}
export function upNext(stops: readonly OnTrip[]): string {
  const next = nextOf(stops);
  return next ? `Next stop: ${next.called}, ${next.town}` : 'Every stop visited';
}

export const IN_BACKUPS =
  'Saved trips go in your backups. If one starts or ends at your location or a spot on the map, the backup only names the closest town.';
export const TRIP_SAVED = 'Saved. You can find it under Your trips.';
export const RECALCULATE = 'Recalculate';
// on an open trip that is saved, like SENT on the form
export const SENT_AGAIN =
  'Recalculate sends your start, your end and the stops to the route service, which keeps a log.';
type Drive = Pick<OneWay, 'stops' | 'way'>;
export const recalculated = (before: Pick<Trip, 'stops' | 'way'>, after: Drive) =>
  `Recalculated: ${driveLine(after)}. It was ${driveLine(before)}.`;
export const stillBest = (drive: Drive) => `This is still the best order: ${driveLine(drive)}.`;
export const tripNotSaved = (why: NotSaved) => (why === 'gone' ? NO_TRIP : notSaved(why));
export const nameTaken = (name: string) => `You already have a trip called ${name}.`;
export const removedTrip = (name: string) => `Removed ${name}. Your visits are unchanged.`;
