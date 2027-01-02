// Your numbers: what your visits to the places of one list add up to, and the miles you drove.
// Worked out every time, so nothing of it is saved, and a visit that is removed doesn't count any
// more.
import {sumOfDrives, type Driven} from '../trips/drives.ts';
import {COURTHOUSES} from '../places/entries.ts';
import {entryOf, listed, nameOf} from '../places/lists.ts';
import type {Building, ListId, Site, State, Visit} from '../shared/types.ts';

export type Counted = Pick<State, 'sites' | 'trips' | 'visits'>;
export type Seen = {site: Site; visit: Visit};
export type Day = {day: string; names: string[]};
export type Built = {year: number; name: string};
export type Numbers = {
  visited: number;
  total: number;
  // the regions of Ohio for the courthouses, the presidents for their sites, or none
  groups: {name: string; seen: number; all: number}[];
  years: {year: string; visits: number}[]; // newest first, without the ones that have none
  busiest: Day | null;
  first: Day | null;
  latest: Day | null;
  oldest: Built | null;
  newest: Built | null;
  driven: Driven; // for every list, because a day can have places of several
};

// your visits to the places of a list, in the order of the days
export const seenOf = ({sites, visits}: Pick<Counted, 'sites' | 'visits'>, list: ListId): Seen[] =>
  listed(sites, list)
    .flatMap(site => {
      const visit = visits.get(site.id);
      return visit ? [{site, visit}] : [];
    })
    .sort((a, b) => a.visit.visitedOn.localeCompare(b.visit.visitedOn));
// The pre-built trips have them: each region's has every courthouse there once. The one that goes
// everywhere isn't a region
export const regionsOf = ({sites, trips}: Pick<Counted, 'sites' | 'trips'>) =>
  trips
    .filter(t => t.stops.length < listed(sites, COURTHOUSES).length)
    .map(({name, stops}) => ({name, places: new Set(stops.map(([id]) => id))}));
const presidentsOf = (sites: readonly Site[]) =>
  [...new Set(sites.map(s => s.about?.president ?? ''))].map(name => ({
    name,
    places: new Set(sites.filter(s => s.about?.president === name).map(s => s.id)),
  }));
function groupsOf({sites, trips}: Pick<Counted, 'sites' | 'trips'>, list: ListId) {
  const by = entryOf(list).grouped?.by;
  if (by === 'region') return regionsOf({sites, trips});
  return by === 'president' ? presidentsOf(listed(sites, list)) : [];
}
// one that took years counts from when it was done
export const yearBuilt = ({built}: Pick<Building, 'built'>) =>
  Number(built?.match(/\d{4}$/)?.[0]) || null;
// the names by the start of the date: all of it for a day, and four letters for a year
function namesBy(seen: readonly Seen[], letters: number): [date: string, names: string[]][] {
  const by = new Map<string, string[]>();
  for (const {site, visit} of seen) {
    const date = visit.visitedOn.slice(0, letters);
    by.set(date, [...(by.get(date) ?? []), nameOf(site)]);
  }
  return [...by];
}
export const daysOf = (seen: readonly Seen[]): Day[] =>
  namesBy(seen, 10).map(([day, names]) => ({day, names}));
// the first of the ones with the most
export const busiestOf = (days: readonly Day[]) =>
  days.reduce<Day | null>(
    (best, d) => (d.names.length > (best?.names.length ?? 0) ? d : best),
    null,
  );

type Asked = Counted & Pick<State, 'list' | 'drives'>;
export function numbersOf({sites, list, trips, visits, drives}: Asked): Numbers {
  const seen = seenOf({sites, visits}, list);
  const groups = groupsOf({sites, trips}, list);
  const days = daysOf(seen);
  const ages = seen
    .flatMap(({site}) => {
      const year = yearBuilt(site.main);
      return year ? [{year, name: nameOf(site)}] : [];
    })
    .sort((a, b) => a.year - b.year);
  return {
    visited: seen.length,
    total: listed(sites, list).length,
    groups: groups.map(({name, places}) => ({
      name,
      seen: seen.filter(s => places.has(s.site.id)).length,
      all: places.size,
    })),
    years: namesBy(seen, 4)
      .map(([year, names]) => ({year, visits: names.length}))
      .reverse(),
    busiest: busiestOf(days),
    first: days[0] ?? null,
    latest: days.at(-1) ?? null,
    oldest: ages[0] ?? null,
    newest: ages.at(-1) ?? null,
    driven: sumOfDrives(drives),
  };
}
