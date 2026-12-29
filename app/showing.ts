// Which search goes with what is showing. A new kind is added to Showing in types.ts, and TypeScript then asks for it here and in screens.tsx.
import {EVERYWHERE, type Search} from './search.ts';
import {nearOf, nearSearch, nearing} from './nearView.ts';
import {stopsOn, tripSearch} from './tripView.ts';
import type {Place} from './places.ts';
import type {State} from './state.ts';

export function searchOf({showing, near, trips}: Pick<State, 'showing' | 'near' | 'trips'>, places: readonly Place[]): Search {
  switch (showing.what) {
    case 'near': { const from = nearOf({showing, near}); return nearing(from) ? nearSearch(from, places) : EVERYWHERE; }   // no starting point yet
    case 'trip': { const trip = trips.find(t => t.id === showing.id); return trip ? tripSearch(stopsOn(trip, places, showing.from)) : EVERYWHERE; }
    case 'ohio': case 'trips': return EVERYWHERE;
  }
}
