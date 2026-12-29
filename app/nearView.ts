// What the near me panel says. No screen in here, so tests/unit can check it directly.
import {far, gap, nearest, when} from './logic.ts';
import {nearing} from './places.ts';
import type {Place} from './listView.ts';
import type {Near, Town} from './types.ts';
import type {Spot} from './location.ts';

export function foundLine(near: Near, places: Place[], ready: boolean): string {   // ready: the visits have loaded, so it is known what is left
  if (!nearing(near)) return '';
  const list = places.map(p => ({county: p.county, been: p.been, miles: p.miles ?? 0})).sort((a, b) => a.miles - b.miles), n = list.filter(p => p.miles <= near.miles), left = n.filter(p => !p.been).length, reach = near.miles === 1 ? '1 mile' : near.miles + ' miles', [closest] = list;
  if (!n.length) return `No courthouses within ${reach} of ${near.label}.` + (closest ? ` The closest is ${closest.county} County, ${far(closest.miles).toLowerCase()} away.` : '');
  const visited = !ready ? '' : left === n.length ? ', none visited yet' : left ? `, ${left} not visited` : n.length === 1 ? ', already visited' : ', all visited';
  return `${n.length === 1 ? '1 courthouse' : n.length + ' courthouses'} within ${reach} of ${near.label}${visited}.`;
}
export function hintLine({near, towns, finding, snag, now = new Date()}: {near: Near; towns: readonly Town[]; finding: boolean; snag: string; now?: Date}): string {
  if (snag || finding) return snag;
  if (!nearing(near)) return 'Use your location, tap your spot on the map, or type a town.';
  const at = near.gps && when(near.setAt, now); return near.gps ? `Near ${nearest(towns, near.lat, near.lng)}${at ? ', found ' + at : ''}.` : '';
}
export const moved = (near: Near, to: Spot) => !nearing(near) || !near.gps || gap(to.lat, to.lng, near.lat, near.lng) > .25;   // far enough to be worth moving the map for
export const sameStart = (a: Near, b: Near) => a.on === b.on && a.lat === b.lat && a.lng === b.lng && a.label === b.label;
