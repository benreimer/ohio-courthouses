// Which search goes with what is showing. A new kind is added to Showing in types.ts, and
// TypeScript then asks for it here and in trips.ts.
import {EVERYWHERE, type Search} from '../places/search.ts';
import {routeSearch} from '../trips/routeView.ts';
import {nearing, nearOf, nearSearch} from '../near/nearView.ts';
import {stopsOn, tripSearch} from '../trips/tripView.ts';
import {tripOf} from '../trips/trips.ts';
import type {Place} from '../places/places.ts';
import type {State} from '../shared/types.ts';

export function searchOf(
  {
    showing,
    near,
    route,
    ...all
  }: Pick<State, 'showing' | 'near' | 'route' | 'trips' | 'savedTrips' | 'custom'>,
  places: readonly Place[],
): Search {
  switch (showing.what) {
    // no starting point yet
    case 'near': {
      const from = nearOf({showing, near});
      return nearing(from) ? nearSearch(from, places) : EVERYWHERE;
    }
    case 'trip': {
      const trip = tripOf(all, showing.id);
      return trip ? tripSearch(stopsOn(trip, places, showing.from), trip) : EVERYWHERE;
    }
    case 'route':
      return routeSearch(route);
    case 'start':
    case 'ohio':
    case 'trips':
    case 'choices':
      return EVERYWHERE;
  }
}
