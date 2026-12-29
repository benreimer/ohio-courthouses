// What the shared data says about each county, for the map, the list and the counts alike. No screen in here, so tests/unit can check it directly.
import {gap} from './logic.ts';
import {stopsOf} from './tripView.ts';
import {courthouse, type PlaceId} from './ids.ts';
import type {Place} from './listView.ts';
import type {State} from './state.ts';
import type {County, Friend, Near, Start} from './types.ts';
type Known = Pick<State, 'counties' | 'visits' | 'friends' | 'goal' | 'near' | 'trips' | 'trip'>;

export const friendsAt = ({friends}: {friends: {values(): Iterable<Friend>}}, id: PlaceId) => [...friends.values()].filter(p => Object.hasOwn(p.visits, id));
export const together = ({goal, friends}: Pick<State, 'goal' | 'friends'>) => goal === 'all' && friends.size > 0;   // friends' visits count toward the goal
export const nearing = (near: Near): near is Near & Start => near.on && near.lat !== undefined;                       // near me is on, and knows where to start from
export const milesTo = (near: Near, county: County) => nearing(near) ? gap(near.lat, near.lng, ...county.main.at) : null;

export function placesOf(data: Known): Place[] {
  const all = together(data), {near, trip} = data, open = trip && data.trips.find(t => t.id === trip.id), stops = new Map((open ? stopsOf(open, trip.from) : []).map(s => [s.id, s]));
  return data.counties.map(c => {
    const here = courthouse(c.fips), visit = data.visits.get(here) ?? null, friends = friendsAt(data, here).map(p => p.name);
    return {id: c.fips, county: c.county, seat: c.seat, visit, friends, been: !!visit || (all && friends.length > 0), miles: milesTo(near, c), stop: stops.get(c.fips) ?? null};
  });
}
export function totals(data: Omit<Known, 'near' | 'trips' | 'trip'>) {   // how many counties: yours, everyone's together, and toward the goal that is switched on
  const places = placesOf({...data, near: {on: false, miles: 0}, trips: [], trip: null}), count = (yes: (p: Place) => boolean) => places.filter(yes).length;
  return {mine: count(p => !!p.visit), together: count(p => !!p.visit || p.friends.length > 0), goal: count(p => p.been)};
}
