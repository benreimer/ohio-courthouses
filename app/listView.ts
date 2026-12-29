// What the list shows: which places, in what order, and the words on each row. No screen in here, so tests/unit can check it directly.
import {nice, mi, far, joined} from './logic.js';
import {inOrder, type Stop} from './tripView.ts';

export type Visit = {d: string; n: string; p: string[]; at: string};   // date, notes, photo ids, last change
export type Place = {
  id: string; county: string; seat: string;
  visit: Visit | null;       // yours
  friends: string[];         // names of friends who have been
  been: boolean;             // counts toward the goal that is switched on
  miles: number | null;      // from the starting point, when near me is on
  stop: Stop | null;         // its place on the trip that is open
};
export type Tab = 'all' | 'todo' | 'done';
export type Counts = Record<Tab, number>;
export type Row = {id: string; name: string; detail: string; distance: string; note: string; look: string; stop: string};   // stop: its number on a trip
export type Search = {tab: Tab; text: string; within: number | null; ready: boolean; trip: boolean};   // within: near me's distance, or null when it is off. trip: one is open

export function rowOf({id, county, seat, visit, friends, miles, stop}: Place): Row {
  const photos = visit ? visit.p.length : 0;
  return {
    id, name: county,
    detail: [seat, visit?.n && 'notes', photos && (photos === 1 ? '1 photo' : `${photos} photos`), visit && friends.length && 'also ' + joined(friends)].filter(Boolean).join(' · '),
    distance: stop ? stop.n === 1 ? 'Start' : `${mi(stop.miles)} · ${stop.minutes} min` : miles === null ? '' : mi(miles),
    note: visit ? nice(visit.d) : joined(friends),
    look: (visit ? 'lit' : '') + (miles === null && !stop ? '' : ' near'),
    stop: stop ? String(stop.n) : '',
  };
}

export function listView(places: Place[], {tab, text, within, ready, trip}: Search): {rows: Row[]; counts: Counts | null; empty: string} {
  const near = within !== null, away = (p: Place) => p.miles ?? Infinity, q = near || trip ? '' : text.trim().toLowerCase();   // near me and a trip have no search box
  const list = trip ? inOrder(places) : near ? [...places].sort((a, b) => away(a) - away(b)) : places;
  const found = list.filter(p => (!q || p.county.toLowerCase().includes(q) || p.seat.toLowerCase().includes(q)) && (!near || away(p) <= within));
  const tabs: Record<Tab, Place[]> = {all: found, todo: found.filter(p => !p.been), done: found.filter(p => p.been)}, rows = tabs[tab].map(rowOf);
  // Until the visits have loaded, 0 visited could be untrue, so there are no numbers at all.
  const counts = ready && places.length ? {all: tabs.all.length, todo: tabs.todo.length, done: tabs.done.length} : null;
  return {rows, counts, empty: rows.length || !places.length ? '' : reason()};

  function reason() {
    const next = near && list.find(p => !p.been);
    if (trip && ready) return tab === 'done' ? 'No visits on this trip yet.' : 'Every stop on this trip is visited.';
    if (near && tab === 'done') return 'No visits in this range yet.';
    if (next) return `Nothing left to visit in this range. The closest one left is ${next.county} County, ${far(away(next)).toLowerCase()} away.`;
    if (q) return `No county or county seat matches “${text.trim()}”.`;
    if (tab === 'done') return ready ? 'No visits yet. Tap a county to log your first one.' : 'Your visits have not loaded yet.';
    return 'Every courthouse is visited.';
  }
}
