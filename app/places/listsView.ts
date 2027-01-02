// What the lists say beside the words of their own, which are in entries.ts. No screen in here, so
// tests/unit can check it directly.
import {entryOf, LISTS} from './lists.ts';
import type {Words} from './entries.ts';
import type {Place} from './places.ts';
import type {ListId} from '../shared/types.ts';

// for a screen that has the places
export const wordsOf = ([first]: readonly Pick<Place, 'list'>[]): Words =>
  entryOf(first?.list ?? '').words;
export const many = ({one, many}: Words, n: number) => `${n} ${n === 1 ? one : many}`;

/* ---------- several close together on the map ---------- */
export const WHICH_ONE = 'Which one?';

/* ---------- the start screen ---------- */
export const WHICH = 'What are you visiting?';
export const SWITCH = 'You can switch at any time. Tap the title at the top.';
// seen: null until the visits have loaded
export const listLines = (count: (list: ListId) => {seen: number; all: number} | null) =>
  LISTS.map(list => {
    const n = count(list);
    return {
      list,
      title: entryOf(list).words.title,
      seen: n ? String(n.seen) : '–',
      of: n ? `of ${n.all}` : '',
      left: !n ? '' : n.seen < n.all ? `${n.all - n.seen} to go` : 'Every one visited',
    };
  });
