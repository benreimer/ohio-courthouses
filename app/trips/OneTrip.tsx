// The trip that is open: how far it has got, what it takes, which stop is next and where it starts.
// The map above it and the list below it show the stops themselves.
import {RoadCredit, TripCredit} from '../ui/Credits.tsx';
import {sentNew} from './choicesView.ts';
import {wordsOf} from '../places/listsView.ts';
import {LookForNew} from './NewTrips.tsx';
import {KeepTrip, type KeepTripProps} from './SavedTrips.tsx';
import {directionsLink, severalLink} from '../places/directions.ts';
import {offerFor, type Offer} from './drives.ts';
import {offerLines, savedLine} from './drivesView.ts';
import {useLocate} from '../near/useLocate.ts';
import {progress, SENT_AGAIN} from './savedTripsView.ts';
import {closestStop, sameTrip} from './trips.ts';
import {
  aboutLines,
  addedLine,
  daysLine,
  doneLine,
  doneWith,
  DRIVING,
  nextLine,
  nextOf,
  noStart,
  severalLine,
  stopsOn,
  tripLine,
  startName,
} from './tripView.ts';
import {notSaved} from '../ui/troubleView.ts';
import type {TripActions} from './tripActions.ts';
import type {Place} from '../places/places.ts';
import type {MapsApp, OpenTrip, Road, Site, State} from '../shared/types.ts';
export type OneTripProps = Omit<KeepTripProps, 'done'> & {
  from: OpenTrip['from'];
  road: Road | null; // straight there, if the trip was just made from it
  places: Place[];
  sites: readonly Site[];
  drives: State['drives'];
  mapsApp: MapsApp;
  actions: Pick<TripActions, 'openNow' | 'startAt' | 'see' | 'foundAt' | 'findNew' | 'saveDrive'>;
};

export function OneTrip({
  trip,
  own,
  from,
  road,
  places,
  sites,
  drives,
  mapsApp,
  ...rest
}: OneTripProps) {
  const {ready, actions} = rest;
  const {finding, why, locate} = useLocate<OpenTrip | null>({
    chosen: {id: trip.id, from},
    now: actions.openNow,
    same: sameTrip,
    found: spot => actions.startAt(closestStop(trip, sites, spot)),
    heard: actions.foundAt,
  });
  const words = wordsOf(places);
  const stops = stopsOn(trip, places, from);
  const next = nextOf(stops);
  const line = nextLine(stops, trip.way);
  const left = stops.filter(p => !p.been);
  const buildings = left.flatMap(p => sites.find(s => s.id === p.id)?.main ?? []);
  const [building] = buildings;
  const several = severalLink(mapsApp, buildings, trip.way?.to ?? null);
  const days = daysLine(trip);
  const offer = offerFor(trip, stops, drives);
  async function addMiles({day, miles}: Offer) {
    const saved = await actions.saveDrive(day, miles);
    rest.say(saved.ok ? savedLine({day, miles}) : notSaved(saved.why));
  }
  const added = addedLine(trip, road);
  const done = own ? progress(stops, own) : doneLine(stops);
  return (
    <div className="panel">
      <KeepTrip {...rest} {...{trip, own, done}}>
        <p id="tripsum">{tripLine(trip)}</p>
        {days && <p id="tripdays">{days}</p>}
        {added && <p id="added">{added}</p>}
        <p id="tripdone">{ready && done}</p>
      </KeepTrip>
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
              {several && (
                <a id="nextstops" className="go" href={several.href} target="_blank" rel="noopener">
                  {severalLine(several, left.length, stops.length)}
                </a>
              )}
            </>
          ) : (
            <>
              <p>{doneWith(stops)}</p>
              {offer && (
                <div id="tripmiles">
                  <p>{offerLines(offer).text}</p>
                  {offer.has === null && (
                    <button id="addmiles" onClick={() => addMiles(offer)}>
                      {offerLines(offer).button}
                    </button>
                  )}
                </div>
              )}
              {trip.way && (
                <div className="another">
                  <LookForNew
                    ends={trip.way}
                    off={false}
                    words={words}
                    before={trip}
                    actions={actions}
                  />
                  <p className="small">{sentNew(words)}</p>
                </div>
              )}
            </>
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
                  {startName(p)}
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
      <p className="small">
        {own?.way && `${SENT_AGAIN} `}
        {DRIVING} {trip.way ? <RoadCredit /> : <TripCredit />}
      </p>
      <details id="about">
        <summary>About this trip</summary>
        <ul>
          {aboutLines(trip, places[0]?.kind ?? 'courthouse').map(a => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
