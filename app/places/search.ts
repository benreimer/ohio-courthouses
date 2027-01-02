// A search: which courthouses you are looking at. Near me, a trip and a custom one that is
// being made are three kinds, and each answers
// these questions in a file of its own.
// The list, the map and the card only ask, so none of them knows which kind it is. A new kind
// changes the map only if it draws something new. showing.ts picks the one to ask.
import type {Place} from './places.ts';
import type {PlaceId} from '../shared/ids.ts';
import type {Point} from '../shared/types.ts';

export type Tab = 'all' | 'todo' | 'done'; // the list's tabs
export type Mark = {mark: 'A' | 'B'; at: Point};
export type Drawing = {
  // a line this many miles around a spot. The spot is marked, and so are the courthouses inside
  circle: {lat: number; lng: number; miles: number} | null;
  dots: boolean; // the ones that are included have a dot
  stops: readonly PlaceId[]; // these have a number
  // a line along these. With none, the line goes from each stop to the next and back to the first
  road: readonly Point[];
  marks: readonly Mark[]; // where the road starts and ends
  next: PlaceId | null; // the stop that stands out
};
export type Search = {
  byName: boolean; // there is a search box
  includes(place: Place): boolean; // the rest are left out of the list, and faint on the map
  order(a: Place, b: Place): number; // for sorting the ones that are included
  label(place: Place): string; // beside its name: "24 mi", or "27 mi · 35 min"
  number(place: Place): string; // in front of its name, and on the map in place of a dot
  fact(place: Place): string; // on its card: "24 miles from Lima."
  // why a tab has nothing on it, or '' for the usual words. ready: the visits have loaded
  empty(tab: Tab, ready: boolean): string;
  after: string; // said below the whole list
  map: Drawing;
};
// all of Ohio, in the order it came
export const EVERYWHERE: Search = {
  byName: true,
  includes: () => true,
  order: () => 0,
  label: () => '',
  number: () => '',
  fact: () => '',
  empty: () => '',
  after: '',
  map: {circle: null, dots: false, stops: [], road: [], marks: [], next: null},
};
