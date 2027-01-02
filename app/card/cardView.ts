// What the card of a place says. No screen in here, so tests/unit can check it directly.
import {joinNames} from '../shared/names.ts';
import {buildingFacts} from '../places/directions.ts';
import {okDate, shortDate} from '../shared/dates.ts';
import {friendsAt} from '../places/places.ts';
import {secondBuilding, type PlaceId} from '../shared/ids.ts';
import {troubleSaid} from '../ui/troubleView.ts';
import type {Friend, Site, Trouble, Visit} from '../shared/types.ts';

export type Moment = {
  ready: boolean;
  trouble: string;
  visit: Visit | null;
  typed: string | null; // a date that isn't the visit's, or not yet
  removed: boolean; // the visit was just removed, and can come back
};
// What the card of this place says about a save that failed: only if it was one of its own. If
// the visits never loaded, that is about every place.
export const troubleHere = (trouble: Trouble | null, here: PlaceId, ready: boolean) =>
  trouble && (!ready || [here, secondBuilding(here)].some(id => id === trouble.at))
    ? troubleSaid(trouble)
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
// What is known about it, and what the search adds: when a courthouse was built, or the president
export const factLine = ({main, about}: Pick<Site, 'main' | 'about'>, more: string) =>
  [about ? `${about.president}.` : buildingFacts(main), more].filter(Boolean).join(' ');
export const WEBSITE = 'See its website';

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
