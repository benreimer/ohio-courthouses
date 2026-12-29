// What the list shows: which places, in what order, and the words on each row. No screen in here, so tests/unit can check it directly.
import {nice, mi, far, joined} from './logic.js';

export type Visit = {d: string; n: string; p: string[]; at: string};   // date, notes, photo ids, last change
export type Place = {
  id: string; county: string; seat: string;
  visit: Visit | null;       // yours
  friends: string[];         // names of friends who have been
  been: boolean;             // counts toward the goal that is switched on
  miles: number | null;      // from the starting point, when near me is on
};
export type Tab = 'all' | 'todo' | 'done';
export type Row = {id: string; name: string; detail: string; distance: string; note: string; look: string};
export type Search = {tab: Tab; text: string; within: number | null; ready: boolean};   // within: near me's distance, or null when it is off

export function rowOf({id, county, seat, visit, friends, miles}: Place): Row {
  const photos = visit ? visit.p.length : 0;
  return {
    id, name: county,
    detail: [seat, visit?.n && 'notes', photos && (photos === 1 ? '1 photo' : `${photos} photos`), visit && friends.length && 'also ' + joined(friends)].filter(Boolean).join(' · '),
    distance: miles === null ? '' : mi(miles),
    note: visit ? nice(visit.d) : joined(friends),
    look: (visit ? 'lit' : '') + (miles === null ? '' : ' near'),
  };
}

export function listView(places: Place[], {tab, text, within, ready}: Search): {rows: Row[]; empty: string} {
  const near = within !== null, away = (p: Place) => p.miles ?? Infinity, q = near ? '' : text.trim().toLowerCase();   // near me has no search box
  const list = near ? [...places].sort((a, b) => away(a) - away(b)) : places;
  const rows = list.filter(p => (!q || p.county.toLowerCase().includes(q) || p.seat.toLowerCase().includes(q)) && (tab === 'all' || (tab === 'done') === p.been) && (!near || away(p) <= within)).map(rowOf);
  return {rows, empty: rows.length || !places.length ? '' : reason()};

  function reason() {
    const next = near && list.find(p => !p.been);
    if (near && tab === 'done') return 'No visits in this range yet.';
    if (next) return `Nothing left to visit in this range. The closest one left is ${next.county} County, ${far(away(next)).toLowerCase()} away.`;
    if (q) return `No county or county seat matches “${text.trim()}”.`;
    if (tab === 'done') return ready ? 'No visits yet. Tap a county to log your first one.' : 'Your visits have not loaded yet.';
    return 'Every courthouse is visited.';
  }
}
