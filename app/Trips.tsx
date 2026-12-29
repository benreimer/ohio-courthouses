// Trips: the pre-built loops to choose from, and the one that is open: what it takes, which stop is next, and where it starts.
// It takes near me's place on the screen. The list and the map show the stops themselves.
import {useEffect, useRef, useState} from 'react';
import {directionsLink} from './directions.ts';
import {findMe, type NoLocation} from './location.ts';
import {ABOUT, DRIVING, closestStop, daysLine, doneLine, nextLine, nextOf, noStart, stopsOn, tripLine} from './tripView.ts';
import type {TripActions} from './actions.ts';
import type {Place} from './places.ts';
import type {MapsApp} from './directions.ts';
import type {County, OpenTrip, Trip} from './types.ts';
export type TripsProps = {trips: readonly Trip[]; open: OpenTrip | null; places: Place[]; counties: readonly County[]; mapsApp: MapsApp; ready: boolean; actions: TripActions};   // open: null while they are being chosen from

export function Trips(props: TripsProps) {
  const {trips, open, places, ready, actions} = props, trip = trips.find(t => t.id === open?.id);
  return <div id="trip" role="group" aria-label="Trips" tabIndex={-1}>
    <header><h2>{trip ? trip.name : 'Plan a trip'}</h2><button id="tripoff" onClick={actions.close}>{trip ? 'Close trip' : 'Close'}</button></header>
    {trip ? <OneTrip key={trip.id} {...props} trip={trip} from={open!.from}/> : <>
      <p>Each trip is a loop. Start at any stop, and the list and map follow the drive.</p>
      <ul id="trips">{trips.map(t => <li key={t.id}><button onClick={() => actions.open(t.id)}><b>{t.name}</b><span>{tripLine(t)}</span>{ready && <span>{doneLine(stopsOn(t, places))}</span>}</button></li>)}</ul>
      <Small/>
    </>}
  </div>;
}
const Small = () => <p className="small">{DRIVING} Route data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>.</p>;   // the credit has to be readable without a tap

function OneTrip({trip, from, places, counties, mapsApp, ready, actions}: TripsProps & {trip: Trip; from: string}) {
  const [finding, setFinding] = useState(false), [snag, setSnag] = useState(''), busy = useRef(false), start = useRef<string | null>(from);   // start: as it is this moment, or null once this trip is no longer open
  useEffect(() => { start.current = from; return () => { start.current = null; }; }, [from]);
  const stops = stopsOn(trip, places, from), next = nextOf(stops), line = nextLine(stops), building = counties.find(c => c.fips === next?.id)?.main, days = daysLine(trip);
  async function closest() {
    if (busy.current) return; const was = from; busy.current = true; setFinding(true); setSnag('');
    try { const stop = closestStop(trip, counties, await findMe()); if (start.current === was) actions.startAt(stop); }   // or else another stop or trip was chosen in the meantime, and that one stays
    catch (e) { if (start.current === was) setSnag(noStart((e as NoLocation).why)); }
    busy.current = false; setFinding(false);
  }
  return <>
    <div><p id="tripsum">{tripLine(trip)}</p>{days && <p id="tripdays">{days}</p>}<Small/></div>
    {ready && <div id="next">{next && line && building ? <>
      <button id="nextopen" onClick={() => actions.see(next.id)}><small>{line.title}</small><b>{line.name}</b><span>{line.drive}</span></button>
      <a className="go" href={directionsLink(mapsApp, building)} target="_blank" rel="noopener">Directions</a>
    </> : <p>You've visited every stop on this trip.</p>}</div>}
    <div className="start">
      <label htmlFor="startat">Start at</label>
      <select id="startat" value={from} onChange={e => { setSnag(''); actions.startAt(e.target.value); }}>{places.filter(p => stops.some(s => s.id === p.id)).map(p => <option key={p.id} value={p.id}>{p.county}, {p.seat}</option>)}</select>
      <button id="closest" disabled={finding} onClick={closest}>{finding ? 'Finding you…' : 'Closest to me'}</button>
    </div>
    <p id="triphint" role="status" hidden={!snag}>{snag}</p>
    <details id="about"><summary>About this trip</summary><ul>{ABOUT.map(a => <li key={a}>{a}</li>)}</ul></details>
    <footer><p id="tripdone">{ready && doneLine(stops)}</p><button id="others" onClick={actions.choose}>Other trips</button></footer>
  </>;
}
