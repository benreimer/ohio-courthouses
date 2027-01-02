// How far apart places are, the closest town, and a starting point that makes sense.
import {isStamp} from '../shared/dates.ts';
import {OHIO} from './ohio.ts';
import type {Near, Town} from '../shared/types.ts';

const num = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && v >= lo && v <= hi;
export const isNearOhio = <T extends {lat?: unknown; lng?: unknown}>(
  v: T,
): v is T & {lat: number; lng: number} => num(v.lat, ...OHIO.lat) && num(v.lng, ...OHIO.lng);
export function cleanNear(saved: unknown): Near | null {
  // a saved starting point, with anything odd put right
  if (!saved || typeof saved !== 'object') return null;
  const v: {[K in keyof Near]?: unknown} = saved;
  const o: Near = {on: v.on === true, miles: num(v.miles, 1, 300) ? Math.round(v.miles) : 50};
  if (isNearOhio(v))
    Object.assign(o, {
      lat: v.lat,
      lng: v.lng,
      label: typeof v.label === 'string' && v.label ? v.label.slice(0, 80) : 'your spot',
      gps: v.gps === true,
      setAt: isStamp(v.setAt) ? v.setAt : '',
    });
  return o;
}
export function milesBetween(a: number, b: number, c: number, d: number): number {
  // straight-line miles between two points
  const r = Math.PI / 180;
  const h =
    Math.sin(((c - a) * r) / 2) ** 2 +
    Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 7917.6 * Math.asin(Math.sqrt(h));
}
export const milesInWords = (n: number) =>
  n < 1 ? 'Less than a mile' : Math.round(n) === 1 ? '1 mile' : Math.round(n) + ' miles';
export const shortMiles = (n: number) => (n < 1 ? 'Under 1 mi' : Math.round(n) + ' mi');
// away: how many miles. null only if there are no towns
export const closestTown = (towns: readonly Town[], lat: number, lng: number) =>
  towns.reduce<{town: Town; away: number} | null>((best, town) => {
    const away = milesBetween(lat, lng, town[1], town[2]);
    return best && best.away <= away ? best : {town, away};
  }, null);
export const nearestTown = (towns: readonly Town[], lat: number, lng: number) =>
  closestTown(towns, lat, lng)?.town[0] ?? '';
const plain = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/^saint\b/, 'st')
    .replace(/^(mt|ft)\b/, m => (m === 'mt' ? 'mount' : 'fort'))
    .replace(/,?\s*(oh|ohio)$/, '')
    .replace(/[^a-z]/g, '');
export function findTowns(towns: readonly Town[], text: string): Town[] | null {
  // the five best matches, or null when there is nothing to look for
  const q = plain(text);
  const at0 = (t: Town) => +plain(t[0]).startsWith(q);
  return q
    ? towns
        .filter(t => plain(t[0]).includes(q))
        .sort((a, b) => at0(b) - at0(a) || a[0].length - b[0].length)
        .slice(0, 5)
    : null;
}
