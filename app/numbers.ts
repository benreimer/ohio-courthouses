// Your numbers: what your visits to courthouses add up to. Worked out every time, so nothing of it
// is saved, and a visit that is removed doesn't count any more.
import {courthouse} from './ids.ts';
import type {Building, Site, State, Visit} from './types.ts';

export type Counted = Pick<State, 'sites' | 'trips' | 'visits'>;
export type Seen = {site: Site; visit: Visit};
export type Day = {day: string; counties: string[]};
export type Built = {year: number; county: string};
export type Numbers = {
  visited: number;
  total: number;
  regions: {name: string; seen: number; all: number}[];
  years: {year: string; visits: number}[]; // newest first, without the ones that have none
  busiest: Day | null;
  first: Day | null;
  latest: Day | null;
  oldest: Built | null;
  newest: Built | null;
};

// Other kinds of places would get numbers of their own
export const courthouses = (sites: readonly Site[]) => sites.filter(s => s.id === courthouse(s.in));
// your visits to them, in the order of the days
export const seenOf = ({sites, visits}: Pick<Counted, 'sites' | 'visits'>): Seen[] =>
  courthouses(sites)
    .flatMap(site => {
      const visit = visits.get(site.id);
      return visit ? [{site, visit}] : [];
    })
    .sort((a, b) => a.visit.visitedOn.localeCompare(b.visit.visitedOn));
// The pre-built trips have them: each region's has every courthouse there once. The one that goes
// everywhere isn't a region
export const regionsOf = ({sites, trips}: Pick<Counted, 'sites' | 'trips'>) =>
  trips
    .filter(t => t.stops.length < courthouses(sites).length)
    .map(({name, stops}) => ({name, places: new Set(stops.map(([id]) => id))}));
// one that took years counts from when it was done
export const yearBuilt = ({built}: Pick<Building, 'built'>) =>
  Number(built?.match(/\d{4}$/)?.[0]) || null;
// the counties by the start of the date: all of it for a day, and four letters for a year
function countiesBy(seen: readonly Seen[], letters: number): [date: string, counties: string[]][] {
  const by = new Map<string, string[]>();
  for (const {site, visit} of seen) {
    const date = visit.visitedOn.slice(0, letters);
    by.set(date, [...(by.get(date) ?? []), site.county]);
  }
  return [...by];
}
export const daysOf = (seen: readonly Seen[]): Day[] =>
  countiesBy(seen, 10).map(([day, counties]) => ({day, counties}));
// the first of the ones with the most
export const busiestOf = (days: readonly Day[]) =>
  days.reduce<Day | null>(
    (best, d) => (d.counties.length > (best?.counties.length ?? 0) ? d : best),
    null,
  );

export function numbersOf({sites, trips, visits}: Counted): Numbers {
  const seen = seenOf({sites, visits});
  const days = daysOf(seen);
  const ages = seen
    .flatMap(({site: {main, county}}) => {
      const year = yearBuilt(main);
      return year ? [{year, county}] : [];
    })
    .sort((a, b) => a.year - b.year);
  return {
    visited: seen.length,
    total: courthouses(sites).length,
    regions: regionsOf({sites, trips}).map(({name, places}) => ({
      name,
      seen: seen.filter(s => places.has(s.site.id)).length,
      all: places.size,
    })),
    years: countiesBy(seen, 4)
      .map(([year, counties]) => ({year, visits: counties.length}))
      .reverse(),
    busiest: busiestOf(days),
    first: days[0] ?? null,
    latest: days.at(-1) ?? null,
    oldest: ages[0] ?? null,
    newest: ages.at(-1) ?? null,
  };
}
