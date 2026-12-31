// Trips: the ones to choose from, custom, saved and pre-built, and the one that is open: what it
// takes, which stop is next, and where it starts.
// It takes near me's place on the screen. The list and the map show the stops themselves.
import {useEffect, useState} from 'react';
import {RoadCredit} from './CustomTrip.tsx';
import {KeepTrip, YourTrips} from './SavedTrips.tsx';
import {directionsLink} from './directions.ts';
import {useLocate} from './useLocate.ts';
import {CUSTOM} from './routes.ts';
import {NOT_KEPT} from './routeView.ts';
import {progress} from './savedTripsView.ts';
import {closestStop, sameTrip, savedTripOf, tripOf} from './trips.ts';
import {
  aboutLines,
  daysLine,
  doneLine,
  DRIVING,
  nextLine,
  nextOf,
  noStart,
  stopsOn,
  tripLine,
} from './tripView.ts';
import type {TripActions} from './actions.ts';
import type {Place} from './places.ts';
import type {County, MapsApp, OpenTrip, SavedTrip, State, Trip} from './types.ts';
// open: null while they are being chosen from
export type TripsProps = {
  trips: readonly Trip[];
  savedTrips: State['savedTrips'];
  custom: Trip | null; // the last custom one, until it is saved
  open: OpenTrip | null;
  places: Place[];
  counties: readonly County[];
  mapsApp: MapsApp;
  ready: boolean;
  actions: TripActions;
};

export function Trips(props: TripsProps) {
  const {trips, savedTrips, custom, open, places, ready, actions} = props;
  const id = open?.id ?? '';
  const trip = tripOf({trips, savedTrips, custom}, id);
  const own = savedTripOf({savedTrips}, id);
  const [said, setSaid] = useState({text: '', at: ''});
  // at: the trip it was said about, or '' for the list. Moving on clears it
  const say = (text: string) => setSaid({text, at: actions.openNow()?.id ?? ''});
  // eslint-disable-next-line react-hooks/set-state-in-effect -- it was said about another trip
  useEffect(() => setSaid(was => (was.at === id ? was : {text: '', at: id})), [id]);
  return (
    <div id="trip" className={trip ? '' : 'all'} role="group" aria-label="Trips" tabIndex={-1}>
      <header>
        <h2>{trip ? trip.name : 'Plan a trip'}</h2>
        <button id="tripoff" onClick={actions.close}>
          {trip ? 'Close trip' : 'Close'}
        </button>
      </header>
      {trip ? (
        <OneTrip key={trip.id} {...props} trip={trip} own={own} from={open!.from} say={say} />
      ) : (
        <>
          <ul className="trips">
            <li>
              <button id="custom" onClick={actions.route}>
                <b>Custom trip</b>
                <span>Courthouses along a drive of your own, from A to B</span>
              </button>
            </li>
            {custom && (
              <li>
                <button id="lastcustom" onClick={() => actions.open(custom.id)}>
                  <b>{custom.name}</b>
                  <span>{tripLine(custom)}</span>
                  {ready && <span>{doneLine(stopsOn(custom, places))}</span>}
                  <span>{NOT_KEPT}</span>
                </button>
              </li>
            )}
          </ul>
          {savedTrips.size > 0 && (
            <YourTrips {...{savedTrips, places, ready}} onOpen={actions.open} />
          )}
          {trips.length > 0 && (
            <>
              <h3>Pre-built trips</h3>
              <p>Each trip is a loop. Start at any stop, and the list and map follow the drive.</p>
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
              <Small />
            </>
          )}
        </>
      )}
      <p id="tripsaid" role="status">
        {said.text}
      </p>
    </div>
  );
}
// the credit has to be readable without a tap
const Small = ({custom = false}) => (
  <p className="small">
    {DRIVING}{' '}
    {custom ? (
      <RoadCredit />
    ) : (
      <>
        Route data from{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
          OpenStreetMap
        </a>
        .
      </>
    )}
  </p>
);

// own: the same trip, if it is a saved one
type OneTripProps = TripsProps & {
  trip: Trip;
  own: SavedTrip | undefined;
  from: OpenTrip['from'];
  say: (text: string) => void;
};
function OneTrip({
  trip,
  own,
  from,
  places,
  counties,
  savedTrips,
  mapsApp,
  ready,
  say,
  actions,
}: OneTripProps) {
  const {finding, why, locate} = useLocate<OpenTrip | null>({
    chosen: {id: trip.id, from},
    now: actions.openNow,
    same: sameTrip,
    found: spot => actions.startAt(closestStop(trip, counties, spot)),
  });
  const stops = stopsOn(trip, places, from);
  const next = nextOf(stops);
  const line = nextLine(stops, trip.way);
  const building = counties.find(c => c.fips === next?.id)?.main;
  const days = daysLine(trip);
  const done = own ? progress(stops, own) : doneLine(stops);
  return (
    <>
      <div>
        <p id="tripsum">{tripLine(trip)}</p>
        {days && <p id="tripdays">{days}</p>}
        <Small custom={!!trip.way} />
      </div>
      {ready && (
        <div id="next">
          {next && line && building ? (
            <>
              <button id="nextopen" onClick={() => actions.see(next.id)}>
                <small>{line.title}</small>
                <b>{line.name}</b>
                <span>{line.drive}</span>
              </button>
              <a
                className="go"
                href={directionsLink(mapsApp, building)}
                target="_blank"
                rel="noopener"
              >
                Directions
              </a>
            </>
          ) : (
            <p>You've visited every stop on this trip.</p>
          )}
        </div>
      )}
      {!trip.way && (
        <div className="start">
          <label htmlFor="startat">Start at</label>
          <select id="startat" value={from} onChange={e => actions.startAt(e.target.value)}>
            {places
              .filter(p => stops.some(s => s.id === p.id))
              .map(p => (
                <option key={p.id} value={p.id}>
                  {p.county}, {p.seat}
                </option>
              ))}
          </select>
          <button id="closest" disabled={finding} onClick={() => locate()}>
            {finding ? 'Finding you…' : 'Closest to me'}
          </button>
        </div>
      )}
      <p id="triphint" role="status" hidden={!why}>
        {why && noStart(why)}
      </p>
      <details id="about">
        <summary>About this trip</summary>
        <ul>
          {aboutLines(trip).map(a => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
      <footer>
        <p id="tripdone">{ready && done}</p>
        <button id="others" onClick={actions.choose}>
          Other trips
        </button>
      </footer>
      <KeepTrip {...{trip, own, done, savedTrips, ready, say, actions}} />
      {trip.id === CUSTOM && (
        <button id="reroute" onClick={actions.route}>
          Change the route
        </button>
      )}
    </>
  );
}
