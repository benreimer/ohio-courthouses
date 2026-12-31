// What the county card says. No screen in here, so tests/unit can check it directly.
import {joinNames} from './friends.ts';
import {buildingFacts} from './directions.ts';
import {okDate, shortDate} from './dates.ts';
import {friendsAt} from './places.ts';
import {courthouse, secondBuilding, type CountyCode, type PlaceId} from './ids.ts';
import type {Building, Friend, Trouble, Visit} from './types.ts';

export type Moment = {
  ready: boolean;
  trouble: string;
  visit: Visit | null;
  typed: string | null; // a date that isn't the visit's, or not yet
  removed: boolean; // the visit was just removed, and can come back
};
// What the card of this county says about a save that failed: only if it was one of its own. If
// the visits never loaded, that is about every county.
export const troubleHere = (trouble: Trouble | null, county: CountyCode, ready: boolean) =>
  trouble && (!ready || [courthouse(county), secondBuilding(county)].some(id => id === trouble.at))
    ? trouble.text
    : '';
export type Say = {text: string; undo: boolean};
export function cardSays({ready, trouble, visit, typed, removed}: Moment): Say {
  // one line, the most pressing first
  const just = (text: string): Say => ({text, undo: false});
  if (!ready) return just(trouble || 'Loading your visits…');
  if (typed !== null && !okDate(typed))
    return just(typed ? "Pick a date that isn't in the future." : 'Pick a date.');
  if (trouble) return just(trouble);
  if (visit) return just('Saved.');
  return removed ? {text: 'Visit removed.', undo: true} : just('');
}
export const unread = (n: number) =>
  !n
    ? ''
    : n === 1
      ? "One photo couldn't be read. Try saving it as a JPEG first."
      : `${n} photos couldn't be read. Try saving them as JPEGs first.`;
// more: what the search adds
export const factLine = (b: Building, more: string) => buildingFacts(b) + (more && ' ' + more);

export const seenBy = (friends: Friend[], id: PlaceId) => {
  const who = friendsAt(friends, id);
  return who.length ? `Seen by ${joinNames(who.map(p => p.name))}.` : '';
};
export function friendsSaid(friends: Friend[], id: PlaceId) {
  // null when none of them has been
  const who = friendsAt(friends, id);
  if (!who.length) return null;
  return {
    heading: who.length === 1 ? "A friend's visit" : "Friends' visits",
    visits: who.map(({id: friend, name, color, mergedAt, visits}) => {
      const v = visits[id]!;
      // key: a newer file from them starts over, pictures too
      return {
        key: friend + mergedAt,
        name,
        color,
        date: shortDate(v.visitedOn),
        notes: v.notes,
        photos: v.photoIds.map((photo, i) => ({
          id: photo,
          label: `${name}'s photo ${i + 1} of ${v.photoIds.length}`,
        })),
      };
    }),
  };
}
