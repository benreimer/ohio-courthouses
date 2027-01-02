// The offer to check in: which place you are at, if any, and whether there is a visit to offer. Not
// for second buildings, because the app doesn't know where they are.
// Nothing in here marks a visit. That always takes a tap.
import {milesBetween} from '../places/distance.ts';
import type {PlaceId} from '../shared/ids.ts';
import type {Site, Spotted, State} from '../shared/types.ts';

// How close counts as being there, in miles. The positions come from street addresses and can be a
// block off, and people park a block or two away. A few presidential sites are in reach of a
// courthouse or of each other, and then it is the closest one
export const CLOSE = 0.25;
export const LASTS = 15 * 60_000; // how long an offer stays, in milliseconds

// the closest one, because two can be in reach
export function placeAt(sites: readonly Site[], {lat, lng, within}: Spotted): PlaceId | null {
  // a phone that only knows roughly where it is could be anywhere near
  if (!(within <= CLOSE)) return null;
  let here: {id: PlaceId; miles: number} | null = null;
  for (const {id, main} of sites) {
    const miles = milesBetween(lat, lng, ...main.at);
    if (miles <= CLOSE && !(here && here.miles <= miles)) here = {id, miles};
  }
  return here?.id ?? null;
}
// Where there is a visit to mark. A friend's visit doesn't count as yours
export function offerOf({
  checkIn,
  here,
  visits,
  byId,
}: Pick<State, 'checkIn' | 'here' | 'visits' | 'byId'>): Site | null {
  if (!checkIn || !here || visits.has(here.id)) return null;
  return byId.get(here.id) ?? null;
}
