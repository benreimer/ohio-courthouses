// What the shared data says about each county, for the map, the list and the counts alike. No screen in here, so tests/unit can check it directly.
import {courthouse, type CountyCode, type PlaceId} from './ids.ts';
import type {State} from './state.ts';
import type {Building, Friend, Visit} from './types.ts';
type Known = Pick<State, 'counties' | 'visits' | 'friends' | 'goal'>;
export type Place = {
  id: CountyCode; county: string; seat: string;
  at: Building['at'];        // where its courthouse is
  visit: Visit | null;       // yours
  friends: string[];         // names of friends who have been
  been: boolean;             // counts toward the goal that is switched on
};

export const friendsAt = ({friends}: {friends: {values(): Iterable<Friend>}}, id: PlaceId) => [...friends.values()].filter(p => Object.hasOwn(p.visits, id));
export const together = ({goal, friends}: Pick<State, 'goal' | 'friends'>) => goal === 'all' && friends.size > 0;   // friends' visits count toward the goal

export function placesOf(data: Known): Place[] {
  const all = together(data);
  return data.counties.map(c => {
    const here = courthouse(c.fips), visit = data.visits.get(here) ?? null, friends = friendsAt(data, here).map(p => p.name);
    return {id: c.fips, county: c.county, seat: c.seat, at: c.main.at, visit, friends, been: !!visit || (all && friends.length > 0)};
  });
}
export function totals(data: Known) {   // how many counties: yours, everyone's together, and toward the goal that is switched on
  const places = placesOf(data), count = (yes: (p: Place) => boolean) => places.filter(yes).length;
  return {mine: count(p => !!p.visit), together: count(p => !!p.visit || p.friends.length > 0), goal: count(p => p.been)};
}
