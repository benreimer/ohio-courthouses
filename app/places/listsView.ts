// What the lists say beside the words of their own, which are in entries.ts. No screen in here, so
// tests/unit can check it directly.
import {ENTRIES, type Words} from './entries.ts';
import {entryOf, EVERYTHING, LISTS} from './lists.ts';
import type {Place} from './places.ts';
import type {ListId} from '../shared/types.ts';

// for places of several lists together
const MIXED: Words = {
  title: 'Everything',
  short: 'Everything',
  one: 'place',
  many: 'places',
  each: 'Places',
  hint: "Tap a county or a dot once you've been there.",
  search: 'Search name, town or president',
  noMatch: 'No name, town or president matches',
  noVisits: 'No visits yet. Tap a place to log your first one.',
  map: "Map of Ohio's counties and other places. The list below has the same places.",
};
export const titleOf = (list: ListId) => (list === EVERYTHING ? MIXED : entryOf(list).words).title;
// for a screen that has the places
export const wordsOf = (places: readonly Pick<Place, 'list'>[]): Words => {
  const [first] = places;
  return places.some(p => p.list !== first!.list) ? MIXED : entryOf(first?.list ?? '').words;
};
export const many = ({one, many}: Words, n: number) => `${n} ${n === 1 ? one : many}`;

/* ---------- several close together on the map ---------- */
export const WHICH_ONE = 'Which one?';

/* ---------- the start screen ---------- */
export const WHICH = 'What are you visiting?';
export const SWITCH = 'You can switch at any time. Tap the title at the top.';
// null until the visits have loaded
type Count = (list: ListId) => {seen: number; all: number} | null;
export const listLines = (count: Count) =>
  LISTS.map(list => {
    const n = count(list);
    return {
      list,
      title: titleOf(list),
      seen: n ? String(n.seen) : '–',
      of: n ? `of ${n.all}` : '',
      left: !n ? '' : n.seen < n.all ? `${n.all - n.seen} to go` : 'Every one visited',
    };
  });

/* ---------- the switches in Everything ---------- */
export const SWITCHES = 'What is on the map';
export const switchLines = (off: readonly ListId[], count: Count) =>
  ENTRIES.map(({id: list, look, words}) => {
    const n = count(list);
    return {
      list,
      look,
      name: words.short,
      count: n ? `${n.seen} of ${n.all}` : '',
      on: !off.includes(list),
    };
  });
export type SwitchLine = ReturnType<typeof switchLines>[number];
