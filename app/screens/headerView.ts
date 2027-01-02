// What the top of the screen says. No screen in here, so tests/unit can check it directly.
import {entryOf} from '../places/lists.ts';
import type {Who} from '../map/mapLook.ts';
import {shortName} from '../shared/names.ts';
import {UPDATE_READY} from '../updates/updateView.ts';
import type {Place} from '../places/places.ts';
import type {Friend, ListId, Picking} from '../shared/types.ts';
export type Top = {
  list: ListId;
  picking: Picking;
  trouble: string;
  ready: boolean;
  at: string; // the place you can check in at, or ''
  update: boolean;
  loose: number; // visits that aren't in a backup yet
  seen: number;
  all: number;
  together: boolean; // places that count toward the goal, and whose goal it is
};
export type TopLine = {
  text: string;
  button?: [id: 'nopick' | 'checkin' | 'fresh' | 'backup', label: string];
};
const TAP = {
  near: 'Tap the map where you are.',
  from: 'Tap the map where you start.',
  to: "Tap the map where you're going.",
};
// What can't wait, whichever screen is on, or null. The most pressing first
export function pressing({
  picking,
  trouble,
  ready,
  at,
  update,
}: Pick<Top, 'picking' | 'trouble' | 'ready' | 'at' | 'update'>): TopLine | null {
  if (picking) return {text: TAP[picking], button: ['nopick', 'Cancel']};
  if (trouble || !ready) return {text: trouble || 'Loading your visits…'};
  // you may not be there for long
  if (at) return {text: `You're at the ${at}.`, button: ['checkin', 'Mark visited']};
  return update ? {text: UPDATE_READY, button: ['fresh', 'Reload']} : null;
}
export function topLine({list, loose, seen, all, together, ...top}: Top): TopLine {
  const first = pressing(top);
  if (first) return first;
  if (loose >= 5) return {text: `${loose} visits aren't backed up.`, button: ['backup', 'Back up']};
  if (seen === all)
    return {
      text: together ? 'Together you have visited every one.' : 'You have visited every one.',
    };
  return {text: seen ? `${all - seen} to go.` : entryOf(list).words.hint};
}

/* ---------- the key to the map's colors ---------- */
type Look = {who: Who; text: string};
export function keyOf(
  places: readonly Pick<Place, 'visit' | 'friends'>[],
  friends: readonly Pick<Friend, 'name' | 'color'>[],
): Look[] {
  // friends: the ones who are shown
  const [one, second] = friends;
  if (!one) return [];
  if (second)
    return [
      ...friends.map(p => ({
        who: {you: false, friends: p.color},
        text: shortName(p.name, 18),
      })),
      {who: {you: false, friends: 'several'}, text: 'Several'},
      {who: {you: true, friends: 'several'}, text: 'You too'},
    ];
  const count = (yours: boolean, theirs: boolean) =>
    places.filter(p => !!p.visit === yours && p.friends.length > 0 === theirs).length;
  return [
    {who: {you: true, friends: ''}, text: `Only you ${count(true, false)}`},
    {who: {you: true, friends: one.color}, text: `Both ${count(true, true)}`},
    {
      who: {you: false, friends: one.color},
      text: `Only ${shortName(one.name, 16)} ${count(false, true)}`,
    },
  ];
}
