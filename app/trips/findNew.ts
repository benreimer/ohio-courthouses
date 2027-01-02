// From two ends to a few trips through places not visited yet, whatever the road. The distance
// on the form has nothing to do with it: how much longer the drive gets decides.
// No screen in here, so tests/unit can check it with a pretend route finder.
import {placesOf} from '../places/places.ts';
import {sameEnds, tripFrom, type RouteRequest} from '../routing/route.ts';
import {tripName} from './routeView.ts';
import type {NotFound, RouteFinder} from '../routing/routeFinder.ts';
import type {Choices, State} from '../shared/types.ts';
type Shared = {
  get(): Pick<
    State,
    | 'route'
    | 'showing'
    | 'open'
    | 'sites'
    | 'list'
    | 'off'
    | 'visits'
    | 'friends'
    | 'showFriend'
    | 'goal'
  >;
};
export type TwoEnds = Pick<RouteRequest, 'from' | 'to'>;

// minutes more than driving straight there, with a trip for each, if it gets to more of them
export const EXTRA = [30, 60, 120] as const;

// before: the trip they are looked for from, or none if that was the form
export async function findNew(
  shared: Shared,
  finder: RouteFinder,
  {from, to}: TwoEnds,
  before: Choices['before'] = null,
): Promise<{ok: true; choices: Choices} | {ok: false; why: NotFound}> {
  const {route: _, showing, open, ...data} = shared.get();
  const ends = {from, to};
  const among = placesOf(data).filter(p => !p.been);
  const found = await finder.find(
    {...ends, among, choose: {by: 'time', extra: EXTRA}},
    {
      wanted() {
        const now = shared.get();
        if (now.showing !== showing || (showing.what === 'route' && !sameEnds(now.route, ends)))
          return false;
        // a card that was opened since stays, because someone may be typing in it
        return !now.open || now.open === open;
      },
    },
  );
  if (!found.ok) return found;
  const trips = found.routes.map(route => tripFrom(route, tripName(ends)));
  return {ok: true, choices: {trips, straight: found.routes[0].straight!.minutes, before}};
}
