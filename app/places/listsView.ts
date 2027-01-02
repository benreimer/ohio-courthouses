// What each list is called, and its own words for what every list says. No screen in here, so
// tests/unit can check it directly.
import {LISTS} from './lists.ts';
import type {Place} from './places.ts';
import type {Kind} from '../shared/types.ts';

export type Words = {
  title: string;
  one: string;
  many: string;
  each: string; // in a heading or on a button, for the ones along a drive
  hint: string; // at the top, before the first visit
  search: string;
  noMatch: string;
  noVisits: string;
  map: string; // for whoever can't see it
};
export const WORDS: Record<Kind, Words> = {
  courthouse: {
    title: 'Courthouses',
    one: 'courthouse',
    many: 'courthouses',
    each: 'Courthouses',
    hint: "Tap a county once you've seen its courthouse.",
    search: 'Search county or county seat',
    noMatch: 'No county or county seat matches',
    noVisits: 'No visits yet. Tap a county to log your first one.',
    map: "Map of Ohio's counties. The list below has the same counties.",
  },
  presidential: {
    title: 'Presidential sites',
    one: 'site',
    many: 'sites',
    each: 'Sites',
    hint: "Tap a dot once you've been there.",
    search: 'Search site, town or president',
    noMatch: 'No site, town or president matches',
    noVisits: 'No visits yet. Tap a site to log your first one.',
    map: "Map of Ohio's presidential sites. The list below has the same sites.",
  },
};
export const wordsOf = ([first]: readonly Pick<Place, 'kind'>[]): Words =>
  WORDS[first?.kind ?? 'courthouse'];
export const many = ({one, many}: Words, n: number) => `${n} ${n === 1 ? one : many}`;

/* ---------- several close together on the map ---------- */
export const WHICH_ONE = 'Which one?';

/* ---------- the start screen ---------- */
export const WHICH = 'What are you visiting?';
export const SWITCH = 'You can switch at any time. Tap the title at the top.';
// seen: null until the visits have loaded
export const listLines = (count: (list: Kind) => {seen: number; all: number} | null) =>
  LISTS.map(list => {
    const n = count(list);
    return {
      list,
      title: WORDS[list].title,
      seen: n ? String(n.seen) : '–',
      of: n ? `of ${n.all}` : '',
      left: !n ? '' : n.seen < n.all ? `${n.all - n.seen} to go` : 'Every one visited',
    };
  });
