// A visit: checking what one says, wherever it comes from, writing it down, and counting the ones
// that aren't in a backup.
import {isDate} from '../shared/dates.ts';
import {isPhotoId, known, secondBuilding, type PlaceId} from '../shared/ids.ts';
import type {Logged, Site, Sites, State, Unchecked, Visit, Visits} from '../shared/types.ts';

export const NOTE_LENGTH = 5000;
// Every visit is made here: a new one, and one read from the phone or a file. Whoever asks has
// checked the date.
export const makeVisit = (
  visitedOn: string,
  {notes, photoIds, updatedAt}: Unchecked<Visit> = {},
): Visit => ({
  visitedOn,
  notes: typeof notes === 'string' ? notes.slice(0, NOTE_LENGTH) : '',
  photoIds: Array.isArray(photoIds) ? photoIds.filter(isPhotoId) : [],
  updatedAt: typeof updatedAt === 'string' ? updatedAt : '',
});
// how the phone keeps one. Saved visits look like this, so the names in Visit can't change
export const visitRow = (id: PlaceId, visit: Visit) => ({id, ...visit});
// The ones from the phone that make sense: yours, or a friend's.
export function cleanVisits(
  rows: readonly Unchecked<Visit & {id: PlaceId}>[],
  by: Sites,
): Map<PlaceId, Visit> {
  const visits = new Map<PlaceId, Visit>();
  for (const row of rows)
    if (known(row.id, by) && isDate(row.visitedOn))
      visits.set(row.id, makeVisit(row.visitedOn, row));
  return visits;
}
// How many visits the last backup doesn't have as they are now. One that was restored after it
// counts, although the visit itself can be years old.
export const notKept = ({
  visits,
  restored,
  lastBackup,
}: Pick<State, 'visits' | 'restored' | 'lastBackup'>) =>
  [...visits].filter(([id, v]) => v.updatedAt > lastBackup || (restored[id] ?? '') > lastBackup)
    .length;
// The places with something to save, for a backup and the spreadsheet.
export const sitesWithVisits = (sites: readonly Site[], saved: Visits): Logged[] =>
  sites
    .map(site => ({
      site,
      v: saved.get(site.id) || null,
      w: saved.get(secondBuilding(site.id)) || null,
    }))
    .filter(x => x.v || x.w);
