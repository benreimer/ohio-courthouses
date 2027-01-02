// How a part of the screen reads the shared data. It is drawn again when what it reads changes.
import {useMemo, useSyncExternalStore} from 'react';
import {offerOf} from '../near/checkIn.ts';
import {placesOf, type Place} from '../places/places.ts';
import {searchOf} from './showing.ts';
import {shared} from './state.ts';
import type {Search} from '../places/search.ts';
import type {Kind, State} from '../shared/types.ts';

export const useShared = <K extends keyof State>(name: K): State[K] =>
  useSyncExternalStore(shared.watch, () => shared.get()[name]);
// of the list that is open, or of the one that is asked for
export function usePlaces(which?: Kind): Place[] {
  const sites = useShared('sites');
  const open = useShared('list');
  const list = which ?? open;
  const visits = useShared('visits');
  const friends = useShared('friends');
  const showFriend = useShared('showFriend');
  const goal = useShared('goal');
  return useMemo(
    () => placesOf({sites, list, visits, friends, showFriend, goal}),
    [sites, list, visits, friends, showFriend, goal],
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
