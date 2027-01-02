// The form for a custom trip: where it starts and ends, and how far off the road a place may
// be. Find goes straight to the trip. Once the road is known, the form says how many
// there are along it as the distance changes.
// Look for new ones goes to a few trips to pick from, whatever the distance says.
// Only those two buttons ask the route service, so nothing is sent before one is tapped.
import {useState} from 'react';
import {RoadCredit} from '../ui/Credits.tsx';
import {orNew} from './choicesView.ts';
import {HowFar} from '../near/HowFar.tsx';
import {LookForNew} from './NewTrips.tsx';
import {TownBox} from '../near/TownBox.tsx';
import {wordsOf} from '../places/listsView.ts';
import {noSpotNear} from '../near/nearView.ts';
import {samePlace} from '../routing/route.ts';
import {closeTo, FARTHEST_OFF, isEmptyForm, sameForm, spotEnd, townEnd} from './routeForm.ts';
import {
  endName,
  foundOnRoute,
  LOOKING,
  MAKING_TRIP,
  missing,
  noTrip,
  type NoTrip,
  roadLine,
  SENT,
} from './routeView.ts';
import {useLocate} from '../near/useLocate.ts';
import type {RouteActions} from '../screens/actions.ts';
import type {Place} from '../places/places.ts';
import type {End, Picking, RouteForm, Town} from '../shared/types.ts';
export type RouteProps = {
  route: RouteForm;
  places: Place[];
  towns: readonly Town[];
  picking: Picking;
  ready: boolean;
  actions: RouteActions;
};

export function CustomTrip({route, places, towns, picking, ready, actions}: RouteProps) {
  const {road} = route;
  const words = wordsOf(places);
  // the route that was asked about, until the answer is there, and why it didn't work. Neither
  // says anything about what the route has been changed into since
  const [asked, setAsked] = useState<RouteForm | null>(null);
  const [failed, setFailed] = useState<{why: NoTrip; at: RouteForm} | null>(null);
  const busy = !!asked && sameForm(asked, route);
  const why = failed && sameForm(failed.at, route) ? noTrip(failed.why) : '';
  const lack = missing(route);
  const n = closeTo(route, places).length;
  const off = busy || !!lack || (!!road && !n);
  // the ends start anew each time it is cleared, so a location that is on its way in is dropped
  const [round, setRound] = useState(0);
  const empty = isEmptyForm(route);
  function clear() {
    if (empty) return;
    setRound(round + 1);
    setFailed(null);
    actions.clear();
  }
  async function go() {
    if (off) return;
    setAsked(route);
    setFailed(null);
    const answer = await actions.find();
    setAsked(now => (now === route ? null : now)); // or else another one has been asked about
    if (answer) setFailed({why: answer, at: route});
  }
  const ends = {towns, picking, actions};
  return (
    <div className="panel">
      <div id="route">
        <EndPick key={`A${round}`} {...ends} side="from" mark="A" label="From" end={route.from} />
        <EndPick key={`B${round}`} {...ends} side="to" mark="B" label="To" end={route.to} />
        <HowFar
          miles={route.miles}
          most={FARTHEST_OFF}
          slide={FARTHEST_OFF}
          onMiles={miles => actions.move({miles})}
        />
        <label>
          <input
            id="unseen"
            type="checkbox"
            checked={route.unseen}
            disabled={!ready}
            onChange={e => actions.move({unseen: e.target.checked})}
          />
          Leave out the ones already visited
        </label>
        {/* always there, so a screen reader says what appears in it */}
        <div id="go-on" role="status">
          {road && <p id="roadline">{roadLine(road)}</p>}
          {road && <p id="wayfound">{foundOnRoute(route, places, ready)}</p>}
          {lack && <p id="lack">{lack}</p>}
          {why && <p id="roadwhy">{why}</p>}
        </div>
        {/* not disabled, because then a keyboard would lose its place while it waits */}
        <div className="go-on">
          <button id="look" aria-disabled={off} onClick={go}>
            {!busy ? `Find ${words.many}` : road ? MAKING_TRIP : LOOKING}
          </button>
          <button id="clear" aria-disabled={empty} onClick={clear}>
            Clear
          </button>
        </div>
        <div className="another">
          <p>{orNew(words)}</p>
          <LookForNew ends={route} off={!!lack || !ready} words={words} actions={actions} />
        </div>
        <p className="small">
          {SENT} <RoadCredit />
        </p>
      </div>
    </div>
  );
}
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
    heard: actions.foundAt,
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
