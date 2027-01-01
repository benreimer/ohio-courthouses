// The offer to check in: which courthouse you are at, if any, and whether there is a visit to
// offer. Only the main courthouses, because the app doesn't know where the second buildings are.
// Nothing in here marks a visit. That always takes a tap.
import {milesBetween} from './distance.ts';
import {courthouse, type CountyCode} from './ids.ts';
import type {County, Spotted, State} from './types.ts';

// How close counts as being there, in miles. The positions come from street addresses and can be a
// block off, and people park a block or two away. No two courthouses are within ten miles
export const CLOSE = 0.25;
export const LASTS = 15 * 60_000; // how long an offer stays, in milliseconds

export function courthouseAt(
  counties: readonly County[],
  {lat, lng, within}: Spotted,
): CountyCode | null {
  // a phone that only knows roughly where it is could be anywhere near
  if (!(within <= CLOSE)) return null;
  const here = counties.find(({main: {at}}) => milesBetween(lat, lng, ...at) <= CLOSE);
  return here?.fips ?? null;
}
// Where there is a visit to mark. A friend's visit doesn't count as yours
export function offerOf({
  checkIn,
  here,
  visits,
  byCode,
}: Pick<State, 'checkIn' | 'here' | 'visits' | 'byCode'>): County | null {
  if (!checkIn || !here || visits.has(courthouse(here.id))) return null;
  return byCode.get(here.id) ?? null;
}
