// Pre-built trips: loops that stop at each courthouse once. The order of the stops, which one is next, and what the panel says.
// No screen in here, so tests/unit can check it directly.
import {gap} from './logic.js';
import type {Place} from './listView.ts';
import type {County} from './state.ts';
import type {NoSpot, Spot} from './location.ts';
export type Trip = {id: string; name: string; hours: [low: number, high: number]; days?: number; stops: [id: string, milesToNext: number, minutesToNext: number][]};   // the last one leads back to the first
export type OpenTrip = {id: string; from: string};   // from: the stop it starts at
export type Stop = {id: string; n: number; miles: number; minutes: number};   // the drive is the one from the stop before. For stop 1 that is the way back
type OnTrip = Place & {stop: Stop};

export function stopsOf({stops}: Trip, from: string): Stop[] {
  const start = Math.max(0, stops.findIndex(s => s[0] === from)), at = (i: number) => stops[(start + i + stops.length) % stops.length]!;
  return stops.map((_, i) => ({id: at(i)[0], n: i + 1, miles: at(i - 1)[1], minutes: at(i - 1)[2]}));
}
export function cleanTrip(v: unknown, trips: readonly Trip[]): OpenTrip | null {   // a saved trip, if the app still has it
  const {id, from} = (v ?? {}) as Partial<OpenTrip>, trip = trips.find(t => t.id === id);
  return trip ? {id: trip.id, from: trip.stops.some(s => s[0] === from) ? from! : trip.stops[0]![0]} : null;
}
export function closestStop({stops}: Trip, counties: readonly County[], {lat, lng}: Spot): string {
  const at = new Map(counties.map(c => [c.fips, c.main.at])), far = (id: string) => gap(lat, lng, ...at.get(id)!); return stops.map(s => s[0]).reduce((a, b) => far(b) < far(a) ? b : a);
}

/* ---------- the places on the open trip ---------- */
export const inOrder = (places: readonly Place[]) => places.filter((p): p is OnTrip => !!p.stop).sort((a, b) => a.stop.n - b.stop.n);
export const nextOf = (places: readonly Place[]): OnTrip | undefined => inOrder(places).find(p => !p.been);

/* ---------- words ---------- */
const drive = ({miles}: Stop) => `${Math.round(miles)} miles`, about = ({minutes}: Stop) => `about ${minutes} minutes`;
export const tripLine = ({stops, hours: [low, high]}: Trip) => `${stops.length} stops · ${Math.round(stops.reduce((t, s) => t + s[1], 0)).toLocaleString('en-US')} miles · ${low} to ${high} hours`;
export const daysLine = ({days}: Trip) => days ? `About ${days} days, at 8 hours a day with 10 minutes at each stop.` : '';
export const doneLine = (places: readonly Place[], trip?: Trip) => { const all = trip ? places.filter(p => trip.stops.some(s => s[0] === p.id)) : inOrder(places); return `${all.filter(p => p.been).length} of ${all.length} visited`; };
export function nextLine(places: readonly Place[]) {   // null when every stop is visited
  const next = nextOf(places); if (!next) return null; const all = inOrder(places), {stop} = next, before = all[stop.n - 2];
  return {title: `Next stop, ${stop.n} of ${all.length}`, county: next.county, name: `${next.county} County, ${next.seat}`, drive: before ? `${drive(stop)} from ${before.county}, ${about(stop)}` : 'Your first stop'};
}
export const backLine = (places: readonly Place[]) => { const [first] = inOrder(places); return first ? `Then back to ${first.county} County: ${drive(first.stop)}, ${about(first.stop)}.` : ''; };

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
export const noStart = (why: NoSpot) => ({
  slow: "The phone didn't answer. Try again, or pick a stop.", none: "This browser can't read your location. Pick a stop instead.", far: "You're a long way from Ohio. Pick a stop to start from instead.",
  refused: "The phone didn't allow it. Check Location Services in the phone's settings, or pick a stop.", lost: "The phone couldn't find where you are. Try again outside, or pick a stop.",
})[why];
