// Works out a saved trip again: the same ends and the same stops, in the best order and with the
// drive as it is now. Its name, the day it was saved and what was visited before stay.
// No screen in here, so tests/unit can check it with a pretend route finder.
import {allPlacesOf} from '../places/places.ts';
import {tripFrom} from '../routing/route.ts';
import {noTrip} from './routeView.ts';
import {recalculated, stillBest, tripNotSaved} from './savedTripsView.ts';
import type {TripId} from '../shared/ids.ts';
import type {RouteFinder} from '../routing/routeFinder.ts';
import type {OneWay, Saved, State} from '../shared/types.ts';
type Shared = {
  get(): Pick<
    State,
    'savedTrips' | 'showing' | 'sites' | 'list' | 'visits' | 'friends' | 'showFriend' | 'goal'
  >;
  driveTrip(id: TripId, drive: Pick<OneWay, 'stops' | 'way'>): Promise<Saved>;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Answers with what to tell the person. That is nothing if they have closed the trip, or if it is a
// loop, which has no start and end to ask for
export async function redoTrip(shared: Shared, finder: RouteFinder, id: TripId): Promise<string> {
  const {savedTrips, showing, ...data} = shared.get();
  const trip = savedTrips.get(id);
  if (!trip?.way) return '';
  // all its stops, whatever is switched off on the map, and
  // in the order it has, because what comes out is never longer than what goes in
  const by = new Map(allPlacesOf(data).map(p => [p.id, p]));
  const among = trip.stops.flatMap(([stop]) => by.get(stop) ?? []);
  const {from, to} = trip.way;
  const found = await finder.find(
    {from, to, among, choose: {by: 'all'}},
    {wanted: () => shared.get().showing === showing && shared.get().savedTrips.has(id)},
  );
  if (!found.ok) return noTrip(found.why);
  const {stops, way} = tripFrom(found.routes[0], trip.name);
  if (!same([trip.stops, trip.way], [stops, way])) {
    const saved = await shared.driveTrip(id, {stops, way});
    if (!saved.ok) return tripNotSaved(saved.why);
  }
  return same([trip.stops, trip.way.first], [stops, way.first])
    ? stillBest({stops, way})
    : recalculated(trip, {stops, way});
}
