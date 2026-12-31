// Finding a custom trip, one step after the other: the road between its two ends, the courthouses
// along it, and the best drive through those. The road only says which ones are close enough. Their
// order along it would zigzag, and stopping at them makes the drive a good deal longer.
// No screen in here, so tests/unit can check it with a pretend route service.
import {placesOf} from './places.ts';
import {findRoad, findTour, type NoRoad} from './roads.ts';
import {customTrip, onTheWay, sameEnds, sameRoute, type Ends} from './routes.ts';
import {tripName} from './routeView.ts';
import type {OneWay, Road, State} from './types.ts';
type Shared = {
  get(): Pick<
    State,
    'route' | 'showing' | 'custom' | 'counties' | 'visits' | 'friends' | 'showFriend' | 'goal'
  >;
  foundRoad(ends: Ends, road: Road): void; // it is kept, whatever comes of the trip
};

// What was made since the app was opened. One that the phone has kept from before may be from a
// version that put the stops in another order
const made = new WeakSet<OneWay>();

// Answers with the trip, or with why the service had no road. '' is for when there is nothing to
// show: no courthouse is close enough, or someone has changed the route or gone elsewhere since
export async function findTrip(
  shared: Shared,
  ask = {findRoad, findTour},
): Promise<OneWay | NoRoad | ''> {
  const {route, showing} = shared.get();
  const {from, to} = route;
  if (!from || !to) return '';
  const moved = () => {
    const now = shared.get();
    return now.showing !== showing || !sameRoute(now.route, route);
  };
  if (!route.road) {
    const road = await ask.findRoad([from, to]);
    if (typeof road === 'string') return road;
    shared.foundRoad({from, to}, road);
    if (moved()) return '';
  }
  const {custom, ...now} = shared.get();
  const stops = onTheWay(now.route, placesOf(now));
  if (!stops.length) return '';
  // the last one, if it would be the same again
  const sorted = (ids: string[]) => ids.sort().join();
  if (
    custom &&
    made.has(custom) &&
    sameEnds(custom.way, route) &&
    sorted(custom.stops.map(([id]) => id)) === sorted(stops.map(p => p.id))
  )
    return custom;
  const at = stops.map(({at: [lat, lng]}) => ({lat, lng}));
  const drive = await ask.findTour([from, ...at, to]);
  if (typeof drive === 'string') return drive;
  if (moved()) return '';
  // without the two ends
  const inOrder = drive.order.slice(1, -1).map(i => stops[i - 1]!);
  const trip = customTrip({from, to}, inOrder, drive, tripName({from, to}));
  made.add(trip);
  return trip;
}
