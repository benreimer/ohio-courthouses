// How a part of the screen reads the shared data. It is drawn again when what it reads changes.
import {useMemo, useSyncExternalStore} from 'react';
import {offerOf} from './checkIn.ts';
import {placesOf, type Place} from './places.ts';
import {searchOf} from './showing.ts';
import {shared} from './state.ts';
import type {Search} from './search.ts';
import type {State} from './types.ts';

export const useShared = <K extends keyof State>(name: K): State[K] =>
  useSyncExternalStore(shared.watch, () => shared.get()[name]);
export function usePlaces(): Place[] {
  const counties = useShared('counties');
  const visits = useShared('visits');
  const friends = useShared('friends');
  const showFriend = useShared('showFriend');
  const goal = useShared('goal');
  return useMemo(
    () => placesOf({counties, visits, friends, showFriend, goal}),
    [counties, visits, friends, showFriend, goal],
  );
}
// the courthouse you can check in at, or ''
export function useOffer(): string {
  const checkIn = useShared('checkIn');
  const here = useShared('here');
  const visits = useShared('visits');
  const byCode = useShared('byCode');
  return offerOf({checkIn, here, visits, byCode})?.main.name ?? '';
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
