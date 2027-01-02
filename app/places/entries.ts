// Every list of places there is, in the order they are offered. An entry has all there is to say
// about a list: the file with its places, how they show on the map, what it is called, and how Your
// numbers groups them. Nothing else in the app knows a list by name, so a new one is an entry here,
// its file in public/, and a line for that file in sw.js.
// What only courthouses have, the badges and the regions, asks COURTHOUSES which list that is.
import type {ListId} from '../shared/types.ts';

// what a list is called, and its own words for what every list says
export type Words = {
  title: string;
  short: string; // on its switch in Everything, and beside its bar in your numbers
  one: string;
  many: string;
  each: string; // in a heading or on a button, for the ones along a drive
  hint: string; // at the top, before the first visit
  search: string;
  noMatch: string;
  noVisits: string;
  map: string; // for whoever can't see it
};
// a mark on the map. Its color says who has been, so only its shape can say which list it is on
export type Shape = 'circle' | 'diamond';
export type ListEntry = {
  id: ListId; // phones and friends' files have it, so it never changes
  file: string;
  look: 'area' | Shape; // area: its county fills in, and it goes by the name of the county
  row: string; // one of them in the spreadsheet, and after the name of a county
  grouped: {by: 'region' | 'president'; title: string} | null;
  badges: boolean;
  about: string; // about a trip that stops at some
  words: Words;
};
export const COURTHOUSES: ListId = 'courthouse';
export const ENTRIES: readonly ListEntry[] = [
  {
    id: COURTHOUSES,
    file: 'courthouses.json',
    look: 'area',
    row: 'Courthouse',
    grouped: {by: 'region', title: 'By region'},
    badges: true,
    about:
      "Each stop is the county's main courthouse. Some no longer hold court, so check ahead if you want to go inside.",
    words: {
      title: 'Courthouses',
      short: 'Courthouses',
      one: 'courthouse',
      many: 'courthouses',
      each: 'Courthouses',
      hint: "Tap a county once you've seen its courthouse.",
      search: 'Search county or county seat',
      noMatch: 'No county or county seat matches',
      noVisits: 'No visits yet. Tap a county to log your first one.',
      map: "Map of Ohio's counties. The list below has the same counties.",
    },
  },
  {
    id: 'presidential',
    file: 'presidential.json',
    look: 'circle',
    row: 'Presidential site',
    grouped: {by: 'president', title: 'By president'},
    badges: false,
    about:
      'Some sites close for the winter or on some weekdays. The card of each one has its website.',
    words: {
      title: 'Presidential sites',
      short: 'Presidential',
      one: 'site',
      many: 'sites',
      each: 'Sites',
      hint: "Tap a dot once you've been there.",
      search: 'Search site, town or president',
      noMatch: 'No site, town or president matches',
      noVisits: 'No visits yet. Tap a site to log your first one.',
      map: "Map of Ohio's presidential sites. The list below has the same sites.",
    },
  },
];
