// Pre-built trips: loops that stop at each courthouse once. Which stop is next, what the panel
// says, and the answers for the list and the map. The order of the stops is worked out in trips.ts.
// No screen in here, so tests/unit can check it directly.
import {shortMiles} from './distance.ts';
import {stopsOf, type Stop} from './trips.ts';
import type {Place} from './places.ts';
import type {Search} from './search.ts';
import type {Trip} from './types.ts';
import type {NoSpot} from './location.ts';
import {noSpot} from './locationView.ts';
export type OnTrip = Place & {stop: Stop};

/* ---------- the stops, with what is known about each place ---------- */
export function stopsOn(trip: Trip, places: readonly Place[], from?: string): OnTrip[] {
  const at = new Map(places.map(p => [p.id, p]));
  return stopsOf(trip, from).flatMap(stop => {
    const place = at.get(stop.id);
    return place ? [{...place, stop}] : [];
  });
}
export const nextOf = (stops: readonly OnTrip[]) => stops.find(p => !p.been);
export function tripSearch(stops: readonly OnTrip[]): Search {
  const at = new Map(stops.map(p => [p.id, p.stop]));
  const n = (p: Place) => at.get(p.id)?.n ?? Infinity;
  return {
    byName: false,
    after: backLine(stops),
    fact: () => '',
    includes: p => at.has(p.id),
    order: (a, b) => n(a) - n(b),
    number: p => String(at.get(p.id)?.n ?? ''),
    label(p) {
      const stop = at.get(p.id);
      return !stop
        ? ''
        : stop.n === 1
          ? 'Start'
          : `${shortMiles(stop.miles)} · ${stop.minutes} min`;
    },
    empty: (tab, ready) =>
      !ready
        ? ''
        : tab === 'done'
          ? 'No visits on this trip yet.'
          : 'Every stop on this trip is visited.',
    map: {circle: null, loop: stops.map(p => p.id), next: nextOf(stops)?.id ?? null},
  };
}

/* ---------- words ---------- */
const drive = ({miles}: Stop) => `${Math.round(miles)} miles`;
const about = ({minutes}: Stop) => `about ${minutes} minutes`;
export const tripLine = ({stops, hours: [low, high]}: Trip) =>
  `${stops.length} stops · ${Math.round(stops.reduce((t, s) => t + s[1], 0)).toLocaleString('en-US')} miles · ${low} to ${high} hours`;
export const daysLine = ({days}: Trip) =>
  days ? `About ${days} days, at 8 hours a day with 10 minutes at each stop.` : '';
export const doneLine = (stops: readonly OnTrip[]) =>
  `${stops.filter(p => p.been).length} of ${stops.length} visited`;
export function nextLine(stops: readonly OnTrip[]) {
  // null when every stop is visited
  const next = nextOf(stops);
  if (!next) return null;
  const {stop} = next;
  const before = stops[stop.n - 2];
  return {
    title: `Next stop, ${stop.n} of ${stops.length}`,
    county: next.county,
    name: `${next.county} County, ${next.seat}`,
    drive: before ? `${drive(stop)} from ${before.county}, ${about(stop)}` : 'Your first stop',
  };
}
export const backLine = ([first]: readonly OnTrip[]) =>
  first ? `Then back to ${first.county} County: ${drive(first.stop)}, ${about(first.stop)}.` : '';

export const DRIVING = "Driving time only. Traffic, stops and breaks aren't included.";
export const ABOUT = [
  "Miles and hours cover the whole loop, back to your first stop. Getting to the first stop isn't included.",
  "Courthouses you've already visited stay in the trip and in its totals.",
  'Hours are a range because two route services gave different times. The minutes for each stop are from the slower one. Your drive may differ.',
  "Worked out in December 2026. Roadwork, closures and tolls aren't included, so follow your maps app on the day.",
  "Each stop is the county's main courthouse. Some no longer hold court, so check ahead if you want to go inside.",
  "The line on the map joins the stops in order. It doesn't follow the roads.",
  "The order keeps driving time short. It doesn't consider scenery or opening hours.",
  "Regions follow ServeOhio's county list.",
];
export const noStart = (why: NoSpot) =>
  noSpot(why, {
    or: 'pick a stop',
    pick: 'Pick a stop instead.',
    start: 'Pick a stop to start from instead.',
  });
