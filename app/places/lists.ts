// Which places are on which list. One list is open at a time, or Everything, which has the places
// of all of them, each with a switch. The map, the rows, the count, near me and the trips follow
// that. Visits, friends and backups are about all of them, whatever is open.
import {ENTRIES, type ListEntry, type Shape} from './entries.ts';
import type {ListId, Site, State} from '../shared/types.ts';

// in the order they are offered
const EACH: readonly ListId[] = ENTRIES.map(e => e.id);
export const EVERYTHING: ListId = 'everything';
export const LISTS: readonly ListId[] = [...EACH, EVERYTHING];
export const isList = (x: unknown): x is ListId => LISTS.some(id => id === x);
export const entryOf = (list: ListId): ListEntry => ENTRIES.find(e => e.id === list) ?? ENTRIES[0]!;
export const listed = (sites: readonly Site[], ...lists: readonly ListId[]) =>
  sites.filter(s => s.on.some(list => lists.includes(list)));

/* ---------- everything ---------- */
// The lists whose places are there now: the one that is open, or all that are switched on. off is
// only about Everything
export const listsOn = ({list, off}: Pick<State, 'list' | 'off'>): readonly ListId[] =>
  list === EVERYTHING ? EACH.filter(l => !off.includes(l)) : [list];
// What is off after a tap on a switch. Something is always on, so the last one that goes off turns
// the others on
export function afterSwitch(off: readonly ListId[], list: ListId): readonly ListId[] {
  const next = off.includes(list) ? off.filter(l => l !== list) : [...off, list];
  return next.length < EACH.length ? next : [list];
}
// as the phone has it, without lists that are gone
export function readOff(saved: unknown): readonly ListId[] | null {
  if (!Array.isArray(saved)) return null;
  const off = EACH.filter(list => saved.includes(list));
  return off.length < EACH.length ? off : [];
}

/* ---------- on the map, and in words ---------- */
// the mark of its places, or null if their counties fill in for that
export function shapeOf(list: ListId): Shape | null {
  const {look} = entryOf(list);
  return look === 'area' ? null : look;
}
export const isArea = (list: ListId) => !shapeOf(list);
// of the marks that explain the colors, or null if the counties do
export const keyShape = (lists: readonly ListId[]) =>
  lists.some(isArea) ? null : shapeOf(lists[0]!);
// What people call a place on a list: in the rows, and in a sentence. Without a list, it is the
// first one that the place is on
type Named = Pick<Site, 'on' | 'county' | 'main'>;
export const nameOf = ({on, county, main}: Named, list: ListId = on[0]!) =>
  isArea(list) ? county : main.name;
export const calledOf = ({on, county, main}: Named, list: ListId = on[0]!) =>
  isArea(list) ? `${county} County` : main.name;
// beside places of other lists, where a county alone could be any of them. A building can have
// another name of its own, such as a justice center, and its card has that
export const fullNameOf = ({on, county, main}: Named, list: ListId = on[0]!) =>
  isArea(list) ? `${county} County ${entryOf(list).row}` : main.name;
