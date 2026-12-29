// What the county card says. No screen in here, so tests/unit can check it directly.
import {about, far, joined, nice, okDate} from './logic.js';
import {friendsAt} from './places.ts';
import type {Building} from './state.ts';
import type {Friend} from './friendsView.ts';
import type {Visit} from './listView.ts';

export type Moment = {
  ready: boolean; trouble: string; visit: Visit | null;
  asking: boolean;        // Remove was tapped, and the visit has photos
  typed: string | null;   // a date that isn't the visit's, or not yet
  removed: boolean;       // the visit was just removed, and can come back
};
export type Say = {text: string; buttons: [id: 'yes' | 'no' | 'back', label: string][]};
export function cardSays({ready, trouble, visit, asking, typed, removed}: Moment): Say {   // one line, the most pressing first
  const just = (text: string): Say => ({text, buttons: []});
  if (!ready) return just(trouble || 'Loading your visits…');
  if (asking && visit) return {text: `Remove this visit and delete its ${visit.p.length === 1 ? 'photo' : visit.p.length + ' photos'} for good?`, buttons: [['yes', 'Remove'], ['no', 'Keep']]};
  if (typed !== null && !okDate(typed)) return just(typed ? "Pick a date that isn't in the future." : 'Pick a date.');
  if (trouble) return just(trouble);
  if (visit) return just('Saved.');
  return removed ? {text: 'Visit removed.', buttons: [['back', 'Undo']]} : just('');
}
export const unread = (n: number) => !n ? '' : n === 1 ? "One photo couldn't be read. Try saving it as a JPEG first." : `${n} photos couldn't be read. Try saving them as JPEGs first.`;
export const factLine = (b: Building, miles: number | null, from: string) => about(b) + (miles === null ? '' : ` ${far(miles)} from ${from}.`);

export const seenBy = (friends: Friend[], id: string) => { const who = friendsAt({friends}, id); return who.length ? `Seen by ${joined(who.map(p => p.name))}.` : ''; };
export function friendsSaid(friends: Friend[], id: string) {   // null when none of them has been
  const who = friendsAt({friends}, id); if (!who.length) return null;
  return {heading: who.length === 1 ? "A friend's visit" : "Friends' visits", visits: who.map(({id: friend, name, mergedAt, visits}) => {
    const v = visits[id]!; return {key: friend + mergedAt, name, date: nice(v.visitedOn), notes: v.notes, photos: v.photoIds.map((photo, i) => ({id: photo, label: `${name}'s photo ${i + 1} of ${v.photoIds.length}`}))};   // key: a newer file from them starts over, pictures too
  })};
}
