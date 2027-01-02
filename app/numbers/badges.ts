// The badges: what each one takes, how far it is, and the day it was earned. Like your numbers,
// they are worked out from your visits every time.
import {COURTHOUSES} from '../places/entries.ts';
import {listed} from '../places/lists.ts';
import {busiestOf, daysOf, regionsOf, seenOf, yearBuilt} from './numbers.ts';
import type {Counted, Seen} from './numbers.ts';
import type {Site, State} from '../shared/types.ts';

export type BadgeKind = 'count' | 'region' | 'day' | 'edges' | 'old' | 'new' | 'photos';
export type Badge = {
  id: string;
  kind: BadgeKind;
  region: string; // its name, or ''
  of: number; // how many it takes
  got: number;
  on: string; // the day it was earned, or '' until then
  left: string[]; // the counties it still takes, for the ones that are about a few places
};
const IN_ONE_DAY = 5;
const WITH_PHOTOS = 10;
const OLD = 1850;
const NEW = 1950;

// the ones that lie farthest to the north, east, south and west
function edgesOf(sites: readonly Site[]): Site[] {
  const farthest = (how: (s: Site) => number) =>
    sites.reduce<Site | undefined>(
      (best, s) => (best && how(best) >= how(s) ? best : s),
      undefined,
    );
  const four = [
    farthest(s => s.main.at[0]),
    farthest(s => s.main.at[1]),
    farthest(s => -s.main.at[0]),
    farthest(s => -s.main.at[1]),
  ];
  return sites.filter(s => four.includes(s));
}

export function badgesOf({sites, trips, visits}: Counted): Badge[] {
  const every = listed(sites, COURTHOUSES);
  const seen = seenOf({sites, visits}, COURTHOUSES);
  // earned on the day of the visit that made it enough
  const badge = (
    id: string,
    kind: BadgeKind,
    of: number,
    good: readonly Seen[],
    more: Partial<Badge> = {},
  ): Badge => ({
    id,
    kind,
    region: '',
    of,
    got: good.length,
    on: good[of - 1]?.visit.visitedOn ?? '',
    left: [],
    ...more,
  });
  const few = (id: string, kind: BadgeKind, places: readonly Site[]) => {
    const good = seen.filter(s => places.includes(s.site));
    const left = places.filter(p => !visits.has(p.id)).map(p => p.county);
    return badge(id, kind, places.length, good, {left});
  };
  const count = (id: string, of: number) => badge(id, 'count', Math.ceil(of), seen);
  const days = daysOf(seen);
  const day = days.find(d => d.names.length >= IN_ONE_DAY) ?? busiestOf(days);
  const built = (good: (year: number) => boolean) =>
    every.filter(s => good(yearBuilt(s.main) ?? NaN));
  return [
    count('first', 1),
    count('ten', 10),
    count('quarter', every.length / 4),
    count('half', every.length / 2),
    count('three-quarters', (every.length * 3) / 4),
    count('all', every.length),
    ...regionsOf({sites, trips}).map(({name, places}) =>
      badge(
        name.toLowerCase().replaceAll(' ', '-'),
        'region',
        places.size,
        seen.filter(s => places.has(s.site.id)),
        {region: name},
      ),
    ),
    badge(
      'one-day',
      'day',
      IN_ONE_DAY,
      seen.filter(s => s.visit.visitedOn === day?.day),
    ),
    few('edges', 'edges', edgesOf(every)),
    few(
      'before-1850',
      'old',
      built(y => y < OLD),
    ),
    few(
      'since-1950',
      'new',
      built(y => y >= NEW),
    ),
    badge(
      'photos',
      'photos',
      WITH_PHOTOS,
      seen.filter(s => s.visit.photoIds.length),
    ),
  ];
}
// The ones you have now, and didn't have with the visits from before
export function newBadges(now: Counted, before: State['visits']): Badge[] {
  if (now.visits === before) return [];
  const had = new Set(badgesOf({...now, visits: before}).flatMap(b => (b.on ? b.id : [])));
  return badgesOf(now).filter(b => b.on && !had.has(b.id));
}
