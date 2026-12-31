// What the list shows: the search decides which places and in what order, and this makes the rows
// and the tabs. No screen in here, so tests/unit can check it directly.
import {joinNames} from './friends.ts';
import {shortDate} from './dates.ts';
import type {CountyCode} from './ids.ts';
import type {Place} from './places.ts';
import type {Search, Tab} from './search.ts';

export type Counts = Record<Tab, number>;
export type Row = {
  id: CountyCode;
  name: string;
  detail: string;
  label: string;
  note: string;
  look: string;
  number: string;
};
// text: what is in the search box
export type ListLook = {tab: Tab; text: string};
export const WHOLE_LIST: ListLook = {tab: 'all', text: ''};
// ready: the visits have loaded
export type Look = ListLook & {ready: boolean};

export function rowOf(place: Place, search: Search): Row {
  const {id, county, seat, visit, friends} = place;
  const photos = visit ? visit.photoIds.length : 0;
  const label = search.label(place);
  const who = joinNames(friends.map(p => p.name));
  return {
    id,
    name: county,
    label,
    number: search.number(place),
    detail: [
      seat,
      visit?.notes && 'notes',
      photos && (photos === 1 ? '1 photo' : `${photos} photos`),
      visit && who && 'also ' + who,
    ]
      .filter(Boolean)
      .join(' · '),
    note: visit ? shortDate(visit.visitedOn) : who,
    // sub: the note is below the label, so it is the quieter of the two
    look: (visit ? 'lit' : '') + (label && ' sub'),
  };
}

export function listView(
  places: readonly Place[],
  search: Search,
  {tab, text, ready}: Look,
): {rows: Row[]; counts: Counts | null; empty: string} {
  const q = search.byName ? text.trim().toLowerCase() : '';
  const found = places
    .filter(
      p =>
        search.includes(p) &&
        (!q || p.county.toLowerCase().includes(q) || p.seat.toLowerCase().includes(q)),
    )
    .sort(search.order);
  const tabs: Record<Tab, Place[]> = {
    all: found,
    todo: found.filter(p => !p.been),
    done: found.filter(p => p.been),
  };
  const rows = tabs[tab].map(p => rowOf(p, search));
  // Until the visits have loaded, 0 visited could be untrue, so there are no numbers at all.
  const counts =
    ready && places.length
      ? {all: tabs.all.length, todo: tabs.todo.length, done: tabs.done.length}
      : null;
  return {
    rows,
    counts,
    empty: rows.length || !places.length ? '' : search.empty(tab, ready) || usual(),
  };

  function usual() {
    if (q) return `No county or county seat matches “${text.trim()}”.`;
    if (tab === 'done')
      return ready
        ? 'No visits yet. Tap a county to log your first one.'
        : 'Your visits have not loaded yet.';
    return 'Every courthouse is visited.';
  }
}
