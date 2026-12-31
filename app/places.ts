// What the shared data says about each county, for the map, the list and the counts alike. No
// screen in here, so tests/unit can check it directly.
import {courthouse, type CountyCode, type PlaceId} from './ids.ts';
import type {Building, Friend, State, Visit} from './types.ts';
type Shown = Pick<State, 'friends' | 'showFriend'>;
type Known = Shown & Pick<State, 'counties' | 'visits' | 'goal'>;
export type Place = {
  id: CountyCode;
  county: string;
  seat: string;
  at: Building['at']; // where its courthouse is
  visit: Visit | null; // yours
  friends: Pick<Friend, 'name' | 'color'>[]; // who else has been, of those who are shown
  been: boolean; // counts toward the goal that is switched on
  last: string; // the last day someone who counts was there, or ''
};

// the friend who was picked, everyone, or nobody when only yours are shown
export function shownFriends({friends, showFriend}: Shown): Friend[] {
  if (showFriend === 'mine') return [];
  const one = showFriend && friends.get(showFriend);
  return one ? [one] : [...friends.values()];
}
export const friendsAt = (friends: readonly Friend[], id: PlaceId) =>
  friends.filter(p => Object.hasOwn(p.visits, id));
// friends' visits count toward the goal
export const together = (data: Shown & Pick<State, 'goal'>) =>
  data.goal === 'all' && shownFriends(data).length > 0;

export function placesOf(data: Known): Place[] {
  const all = together(data);
  const shown = shownFriends(data);
  return data.counties.map(c => {
    const here = courthouse(c.fips);
    const visit = data.visits.get(here) ?? null;
    const pals = friendsAt(shown, here);
    const days = [
      ...(visit ? [visit.visitedOn] : []),
      ...(all ? pals.map(p => p.visits[here]!.visitedOn) : []),
    ].sort();
    return {
      id: c.fips,
      county: c.county,
      seat: c.seat,
      at: c.main.at,
      visit,
      friends: pals.map(({name, color}) => ({name, color})),
      been: days.length > 0,
      last: days.at(-1) ?? '',
    };
  });
}
export function totals(places: readonly Place[]) {
  // how many counties: yours, together, and toward the goal that is switched on
  const count = (yes: (p: Place) => boolean) => places.filter(yes).length;
  return {
    mine: count(p => !!p.visit),
    together: count(p => !!p.visit || p.friends.length > 0),
    goal: count(p => p.been),
  };
}
