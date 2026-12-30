// Which search goes with what is showing. A new kind is added to Showing in types.ts, and
// TypeScript then asks for it here and in screens.tsx.
import {EVERYWHERE, type Search} from './search.ts';
import {nearing, nearOf, nearSearch} from './nearView.ts';
import {stopsOn, tripSearch} from './tripView.ts';
import {tripOf} from './trips.ts';
import type {Place} from './places.ts';
import type {State} from './types.ts';

export function searchOf(
  {showing, near, ...all}: Pick<State, 'showing' | 'near' | 'trips' | 'savedTrips'>,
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
      return trip ? tripSearch(stopsOn(trip, places, showing.from)) : EVERYWHERE;
    }
    case 'ohio':
    case 'trips':
      return EVERYWHERE;
  }
}
