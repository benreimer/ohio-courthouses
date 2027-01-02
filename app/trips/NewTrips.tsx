// Places not visited yet: the button that looks for them, on the form and on a finished trip,
// and the screen with a few trips through them, to pick one from.
import {useState} from 'react';
import {RoadCredit} from '../ui/Credits.tsx';
import {choiceLines, lookForNew, LOOKING_FOR_NEW, noNew, pickLine} from './choicesView.ts';
import {wordsOf} from '../places/listsView.ts';
import type {Words} from '../places/entries.ts';
import {sameEnds, type Ends} from '../routing/route.ts';
import {DRIVING} from './tripView.ts';
import type {NewActions} from './tripActions.ts';
import type {NotFound} from '../routing/routeFinder.ts';
import type {Place} from '../places/places.ts';
import type {Choices, Trip} from '../shared/types.ts';

export type LookForNewProps = {
  ends: Ends;
  off: boolean; // it can't look yet
  words: Words; // of the list that is open
  before?: Trip; // the trip that is open, or else this is the form
  actions: Pick<NewActions, 'findNew'>;
};
export function LookForNew({ends, off, words, before, actions}: LookForNewProps) {
  // as on the form: neither says anything about other ends
  const [asked, setAsked] = useState<Ends | null>(null);
  const [failed, setFailed] = useState<{why: NotFound; at: Ends} | null>(null);
  const busy = !!asked && sameEnds(asked, ends);
  const why = failed && sameEnds(failed.at, ends) ? noNew(failed.why, words) : '';
  async function go() {
    const {from, to} = ends;
    if (off || busy || !from || !to) return;
    setAsked(ends);
    setFailed(null);
    const answer = await actions.findNew({from, to}, before);
    setAsked(now => (now === ends ? null : now));
    if (answer) setFailed({why: answer, at: ends});
  }
  // not disabled, because then a keyboard would lose its place while it waits
  return (
    <>
      <button id="looknew" aria-disabled={off || busy} onClick={go}>
        {busy ? LOOKING_FOR_NEW : lookForNew(words)}
      </button>
      <p id="nonew" role="status" hidden={!why}>
        {why}
      </p>
    </>
  );
}

export type PickTripProps = {
  choices: Choices;
  places: readonly Place[];
  actions: Pick<NewActions, 'pick'>;
};
export function PickTrip({choices, places, actions}: PickTripProps) {
  return (
    <div className="panel">
      <p id="between">{pickLine(choices, wordsOf(places))}</p>
      <ul id="choices" className="trips">
        {choices.trips.map(trip => {
          const {title, drive, more, where} = choiceLines(trip, choices.straight, places);
          return (
            <li key={trip.stops.length}>
              <button onClick={() => actions.pick(trip)}>
                <b>{title}</b>
                <span>{drive}</span>
                <span>{more}</span>
                <span>{where}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="small">
        {DRIVING} <RoadCredit />
      </p>
    </div>
  );
}
