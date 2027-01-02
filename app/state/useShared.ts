// How a part of the screen reads the shared data. It is drawn again when what it reads changes.
import {useMemo, useSyncExternalStore} from 'react';
import {offerOf} from '../near/checkIn.ts';
import {LISTS} from '../places/lists.ts';
import {allPlacesOf, placesOf, type Place} from '../places/places.ts';
import {offNow, searchOf} from './showing.ts';
import {shared} from './state.ts';
import type {Search} from '../places/search.ts';
import type {ListId, State} from '../shared/types.ts';

export const useShared = <K extends keyof State>(name: K): State[K] =>
  useSyncExternalStore(shared.watch, () => shared.get()[name]);
// what the places of a list are made of, apart from which list it is
function useVisited() {
  const sites = useShared('sites');
  const visits = useShared('visits');
  const friends = useShared('friends');
  const showFriend = useShared('showFriend');
  const goal = useShared('goal');
  return useMemo(
    () => ({sites, visits, friends, showFriend, goal}),
    [sites, visits, friends, showFriend, goal],
  );
}
// of the list that is open, without what is switched off
export function usePlaces(): Place[] {
  const visited = useVisited();
  const list = useShared('list');
  const off = offNow({showing: useShared('showing'), off: useShared('off')});
  return useMemo(() => placesOf({...visited, list, off}), [visited, list, off]);
}
// of every list, with nothing switched off
export function usePlacesByList(): ReadonlyMap<ListId, Place[]> {
  const visited = useVisited();
  return useMemo(
    () => new Map(LISTS.map(list => [list, allPlacesOf({...visited, list})])),
    [visited],
  );
}
// the place you can check in at, or ''
export function useOffer(): string {
  const checkIn = useShared('checkIn');
  const here = useShared('here');
  const visits = useShared('visits');
  const byId = useShared('byId');
  return offerOf({checkIn, here, visits, byId})?.main.name ?? '';
}
export function useSearch(places: Place[]): Search {
  const showing = useShared('showing');
  const near = useShared('near');
  const route = useShared('route');
  const trips = useShared('trips');
  const savedTrips = useShared('savedTrips');
  const custom = useShared('custom');
  return useMemo(
    () => searchOf({showing, near, route, trips, savedTrips, custom}, places),
    [showing, near, route, trips, savedTrips, custom, places],
  );
}
