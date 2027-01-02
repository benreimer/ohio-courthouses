// From the form to the trip: turns the form into a request, drops the answer if the form has
// changed since, and turns the route into a trip with a name.
// No screen in here, so tests/unit can check it with a pretend route finder.
import {placesOf} from '../places/places.ts';
import {tripFrom, type Ends} from '../routing/route.ts';
import {requestFrom, sameForm} from './routeForm.ts';
import {tripName, type NoTrip} from './routeView.ts';
import type {RouteFinder} from '../routing/routeFinder.ts';
import type {OneWay, Road, State} from '../shared/types.ts';
type Shared = {
  get(): Pick<
    State,
    'route' | 'showing' | 'sites' | 'list' | 'off' | 'visits' | 'friends' | 'showFriend' | 'goal'
  >;
  foundRoad(ends: Ends, road: Road): void; // it is kept, whatever comes of the trip
};

export async function findTrip(
  shared: Shared,
  finder: RouteFinder,
): Promise<{ok: true; trip: OneWay} | {ok: false; why: NoTrip}> {
  const {route: form, showing, ...data} = shared.get();
  const request = requestFrom(form, placesOf(data));
  if (!request) return {ok: false, why: 'incomplete'};
  const found = await finder.find(request, {
    straight: form.road,
    onStraight: road => shared.foundRoad(request, road),
    wanted: () => shared.get().showing === showing && sameForm(shared.get().route, form),
  });
  return found.ok ? {ok: true, trip: tripFrom(found.routes[0], tripName(request))} : found;
}
