// Making a custom trip: where it starts and ends, how far off the road is fine, and the
// courthouses that are on the way. The map and the list show them as it changes.
// Only the two buttons at the end ask the route service, so nothing is sent before that.
import {useState} from 'react';
import {HowFar} from './HowFar.tsx';
import {TownBox} from './TownBox.tsx';
import {noSpotNear} from './nearView.ts';
import {FARTHEST_OFF, onTheWay, sameEnds, samePlace, spotEnd, townEnd} from './routes.ts';
import {
  endName,
  foundOnRoute,
  LOOKING,
  makeHint,
  MAKING_TRIP,
  missing,
  noRoad,
  roadLine,
  SENT,
} from './routeView.ts';
import {useLocate} from './useLocate.ts';
import type {RouteActions} from './actions.ts';
import type {NoRoad} from './roads.ts';
import type {Place} from './places.ts';
import type {End, Picking, Route, Town} from './types.ts';
export type RouteProps = {
  route: Route;
  places: Place[];
  towns: readonly Town[];
  picking: Picking;
  ready: boolean;
  actions: RouteActions;
};

export function CustomTrip({route, places, towns, picking, ready, actions}: RouteProps) {
  const {road} = route;
  const [busy, setBusy] = useState(false);
  // why it didn't work, and what it was about
  const [failed, setFailed] = useState<{why: NoRoad; at: Route} | null>(null);
  const why = failed && sameEnds(failed.at, route) && !failed.at.road === !road && failed.why;
  const lack = missing(route);
  const n = onTheWay(route, places).length;
  async function go() {
    setBusy(true);
    setFailed(null);
    const answer = await (road ? actions.make() : actions.look());
    setBusy(false);
    if (answer) setFailed({why: answer, at: route});
  }
  const ends = {towns, picking, actions};
  return (
    <div id="trip" role="group" aria-label="Custom trip" tabIndex={-1}>
      <header>
        <h2>Custom trip</h2>
        <button id="tripoff" onClick={actions.close}>
          Close
        </button>
      </header>
      <div id="route">
        <EndPick {...ends} side="from" mark="A" label="From" end={route.from} />
        <EndPick {...ends} side="to" mark="B" label="To" end={route.to} />
        <HowFar
          miles={route.miles}
          most={FARTHEST_OFF}
          slide={FARTHEST_OFF}
          onMiles={miles => actions.move({miles})}
        >
          miles
        </HowFar>
        <label>
          <input
            id="unseen"
            type="checkbox"
            checked={route.unseen}
            onChange={e => actions.move({unseen: e.target.checked})}
          />
          Leave out the ones already visited
        </label>
        {road && (
          <div id="go-on">
            <p id="roadline">{roadLine(road)}</p>
            <p id="wayfound" role="status">
              {foundOnRoute(route, places, ready)}
            </p>
          </div>
        )}
        {(!road || n > 0) && (
          <button
            id={road ? 'make' : 'look'}
            disabled={busy || !!lack || (!!road && !ready)}
            onClick={go}
          >
            {road ? (busy ? MAKING_TRIP : 'Make this trip') : busy ? LOOKING : 'Find courthouses'}
          </button>
        )}
        <p id="roadwhy" role="alert">
          {why && noRoad(why)}
        </p>
        {!road && <p id="lack">{lack}</p>}
        {road && n > 0 && <p className="small">{makeHint(n)}</p>}
        <p className="small">
          {SENT} <RoadCredit />
        </p>
      </div>
      <footer>
        <span />
        <button id="others" onClick={actions.choose}>
          Other trips
        </button>
      </footer>
    </div>
  );
}
// what the service asks for: who made it, and where to report a mistake
export const RoadCredit = () => (
  <>
    Routes from{' '}
    <a href="https://map.project-osrm.org/about.html" target="_blank" rel="noopener">
      FOSSGIS
    </a>
    , with data from{' '}
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
      OpenStreetMap
    </a>
    .{' '}
    <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">
      Report a map error
    </a>
  </>
);

type EndPickProps = Pick<RouteProps, 'towns' | 'picking' | 'actions'> & {
  side: 'from' | 'to';
  mark: string; // the letter it has on the map
  label: string;
  end: End | null;
};
function EndPick({side, mark, label, end, towns, picking, actions}: EndPickProps) {
  const {finding, why, forget, locate} = useLocate<End | null>({
    chosen: end,
    now: () => actions.routeNow()[side],
    same: samePlace,
    found: spot => actions.move({[side]: spotEnd(towns, spot)}),
  });
  const box = side + 'town';
  const waiting = picking === side;
  return (
    <div>
      <div className="from">
        <label htmlFor={box}>
          <i className="mark" aria-hidden="true">
            {mark}
          </i>
          {label}
        </label>
        <div className="box">
          <TownBox
            id={box}
            hint="Type a town"
            label={end ? endName(end) : ''}
            towns={towns}
            onTown={town => {
              forget();
              actions.move({[side]: townEnd(town)});
            }}
          />
        </div>
        <button
          id={side + 'me'}
          className="mine"
          disabled={finding}
          aria-label={`${label}: use my location`}
          onClick={() => {
            actions.aim('');
            locate();
          }}
        >
          {finding ? 'Finding you…' : 'Use my location'}
        </button>
        <button
          id={side + 'spot'}
          className="tapmap"
          aria-label={waiting ? undefined : `${label}: tap the map`}
          onClick={() => actions.aim(waiting ? '' : side)}
        >
          {waiting ? 'Cancel' : 'Tap the map'}
        </button>
      </div>
      <p id={box + 'hint'} className="hint" role="status" hidden={!why}>
        {why && noSpotNear(why)}
      </p>
    </div>
  );
}
