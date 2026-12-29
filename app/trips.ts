// The rules of a trip: the order of its stops, the stop to start from, and whether a trip is one the app has.
import {milesBetween} from './distance.ts';
import type {CountyCode} from './ids.ts';
import type {County, OpenTrip, Start, Trip} from './types.ts';

export type Stop = {id: CountyCode; n: number; miles: number; minutes: number};   // the drive is the one from the stop before. For stop 1 that is the way back
export function stopsOf({stops}: Trip, from?: string): Stop[] {   // from: the first stop, or as the trip has it
  const start = Math.max(0, stops.findIndex(s => s[0] === from)), at = (i: number) => stops[(start + i + stops.length) % stops.length]!;
  return stops.map((_, i) => ({id: at(i)[0], n: i + 1, miles: at(i - 1)[1], minutes: at(i - 1)[2]}));
}
export function closestStop({stops}: Trip, counties: readonly County[], {lat, lng}: Pick<Start, 'lat' | 'lng'>): CountyCode {
  const at = new Map(counties.map(c => [c.fips, c.main.at])), far = (id: CountyCode) => milesBetween(lat, lng, ...at.get(id)!); return stops.map(s => s[0]).reduce((a, b) => far(b) < far(a) ? b : a);
}
export function cleanTrip(v: unknown, trips: readonly Trip[]): OpenTrip | null {   // a saved trip, if the app still has it
  const {id, from} = (v ?? {}) as Partial<OpenTrip>, trip = trips.find(t => t.id === id);
  return trip ? {id: trip.id, from: trip.stops.some(s => s[0] === from) ? from! : trip.stops[0]![0]} : null;
}
export const sameTrip = (a: OpenTrip | null, b: OpenTrip | null) => a?.id === b?.id && a?.from === b?.from;   // open at the same stop
