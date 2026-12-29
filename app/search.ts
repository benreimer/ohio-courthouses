// A search: which courthouses you are looking at. Near me and trips are two kinds, and each answers these questions in a file of its own.
// The list, the map and the card only ask, so none of them knows which kind it is. A new kind changes the map only if it draws something new,
// such as a line that doesn't lead back to its start. showing.ts picks the one to ask.
import type {Place} from './places.ts';
import type {CountyCode} from './ids.ts';

export type Tab = 'all' | 'todo' | 'done';   // the list's tabs
export type Drawing = {
  circle: {lat: number; lng: number; miles: number} | null;   // a line this many miles around a spot. The spot is marked, and so are the courthouses inside
  loop: readonly CountyCode[];                                // a line from each of these to the one after, and back to the first
  next: CountyCode | null;                                    // the one on the line that stands out
};
export type Search = {
  byName: boolean;                           // there is a search box
  includes(place: Place): boolean;           // the rest are left out of the list, and faint on the map
  order(a: Place, b: Place): number;         // for sorting the ones that are included
  label(place: Place): string;               // beside its name: "24 mi", or "27 mi · 35 min"
  number(place: Place): string;              // in front of its name, and on the map in place of a dot
  fact(place: Place): string;                // on its card: "24 miles from Lima."
  empty(tab: Tab, ready: boolean): string;   // why a tab has nothing on it, or '' for the usual words. ready: the visits have loaded
  after: string;                             // said below the whole list
  map: Drawing;
};
export const EVERYWHERE: Search = {byName: true, includes: () => true, order: () => 0, label: () => '', number: () => '', fact: () => '', empty: () => '', after: '', map: {circle: null, loop: [], next: null}};   // all of Ohio, in the order it came
