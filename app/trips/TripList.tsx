// All the trips: your own first, also one that isn't saved yet, and then the ones to plan, custom
// and pre-built.
import {TripCredit} from '../ui/Credits.tsx';
import {YourTrips, type YourTripsProps} from './SavedTrips.tsx';
import {doneLine, DRIVING, stopsOn, tripLine} from './tripView.ts';
import {wordsOf} from '../places/listsView.ts';
import type {TripActions} from '../screens/actions.ts';
import type {Trip} from '../shared/types.ts';
export type TripListProps = YourTripsProps & {
  trips: readonly Trip[]; // these come with the app
  actions: Pick<TripActions, 'route'>;
};

export function TripList({trips, ...own}: TripListProps) {
  const {places, ready, actions} = own;
  return (
    <div className="panel">
      <YourTrips {...own} />
      <section aria-labelledby="planning">
        <h3 id="planning">Plan a trip</h3>
        <ul className="trips">
          <li>
            <button id="custom" onClick={() => actions.route()}>
              <b>Custom trip</b>
              <span>{wordsOf(places).each} along a drive of your own, from A to B</span>
            </button>
          </li>
        </ul>
        {trips.length > 0 && (
          <>
            <p>Or take a pre-built one. Each is a loop, and you can start at any stop.</p>
            <ul id="trips" className="trips">
              {trips.map(t => (
                <li key={t.id}>
                  <button onClick={() => actions.open(t.id)}>
                    <b>{t.name}</b>
                    <span>{tripLine(t)}</span>
                    {ready && <span>{doneLine(stopsOn(t, places))}</span>}
                  </button>
                </li>
              ))}
            </ul>
            <p className="small">
              {DRIVING} <TripCredit />
            </p>
          </>
        )}
      </section>
    </div>
  );
}
