// Which places are on which list. One list is open at a time, and the map, the rows, the count,
// near me and the trips follow it. Visits, friends and backups are about all of them.
import {ENTRIES, type ListEntry, type Shape} from './entries.ts';
import type {ListId, Site} from '../shared/types.ts';

// in the order they are offered
export const LISTS: readonly ListId[] = ENTRIES.map(e => e.id);
export const isList = (x: unknown): x is ListId => LISTS.some(id => id === x);
export const entryOf = (list: ListId): ListEntry => ENTRIES.find(e => e.id === list) ?? ENTRIES[0]!;
export const listed = (sites: readonly Site[], list: ListId) =>
  sites.filter(s => s.on.includes(list));
// the mark of its places, or null if their counties fill in for that
export function shapeOf(list: ListId): Shape | null {
  const {look} = entryOf(list);
  return look === 'area' ? null : look;
}
export const isArea = (list: ListId) => !shapeOf(list);
// What people call a place on a list: in the rows, and in a sentence. Without a list, it is the
// first one that the place is on
type Named = Pick<Site, 'on' | 'county' | 'main'>;
export const nameOf = ({on, county, main}: Named, list: ListId = on[0]!) =>
  isArea(list) ? county : main.name;
export const calledOf = ({on, county, main}: Named, list: ListId = on[0]!) =>
  isArea(list) ? `${county} County` : main.name;
