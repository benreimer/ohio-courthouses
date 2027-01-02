// What the shared data says about each place, for the map, the list and the counts alike. No
// screen in here, so tests/unit can check it directly.
import type {PlaceId} from '../shared/ids.ts';
import {calledOf, listed, nameOf} from './lists.ts';
import type {Friend, ListId, MainBuilding, Site, State, Visit} from '../shared/types.ts';
type Shown = Pick<State, 'friends' | 'showFriend'>;
type Known = Shown & Pick<State, 'sites' | 'list' | 'visits' | 'goal'>;
export type Place = Pick<Site, 'id' | 'in' | 'county' | 'town'> & {
  list: ListId; // the one it is on here
  name: string; // in a list
  called: string; // in a sentence
  president: string; // or ''
  at: MainBuilding['at']; // where it is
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

// the places of the list that is open
export function placesOf(data: Known): Place[] {
  const all = together(data);
  const shown = shownFriends(data);
  return listed(data.sites, data.list).map(site => {
    const {id, in: code, county, town, main, about} = site;
    const visit = data.visits.get(id) ?? null;
    const pals = friendsAt(shown, id);
    const days = [
      ...(visit ? [visit.visitedOn] : []),
      ...(all ? pals.map(p => p.visits[id]!.visitedOn) : []),
    ].sort();
    return {
      id,
      list: data.list,
      in: code,
      county,
      town,
      name: nameOf(site, data.list),
      called: calledOf(site, data.list),
      president: about?.president ?? '',
      at: main.at,
      visit,
      friends: pals.map(({name, color}) => ({name, color})),
      been: days.length > 0,
      last: days.at(-1) ?? '',
    };
  });
}
// of several lists together, where a place on two of them is there once
export function onceEach(places: readonly Place[]): Place[] {
  const by = new Map<PlaceId, Place>();
  for (const p of places) if (!by.has(p.id)) by.set(p.id, p);
  return [...by.values()];
}
export function totals(places: readonly Place[]) {
  // how many places: yours, together, and toward the goal that is switched on
  const count = (yes: (p: Place) => boolean) => places.filter(yes).length;
  return {
    mine: count(p => !!p.visit),
    together: count(p => !!p.visit || p.friends.length > 0),
    goal: count(p => p.been),
  };
}
