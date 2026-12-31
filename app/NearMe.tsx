// Near me: a starting point and a distance. The starting point is the phone's own
// location, a town, or a tap on the map.
// It stays on this phone and is left out of backups.
import {useEffect, useRef} from 'react';
import {HowFar} from './HowFar.tsx';
import {TownBox} from './TownBox.tsx';
import {capitalized, foundLine, hintLine, moved, nearing, sameStart} from './nearView.ts';
import {willNotAsk} from './location.ts';
import {useLocate} from './useLocate.ts';
import {useToday} from './useToday.ts';
import type {NearActions} from './actions.ts';
import type {Near, Town} from './types.ts';
import type {Place} from './places.ts';
export type NearProps = {
  near: Near;
  places: Place[];
  towns: readonly Town[];
  picking: boolean;
  ready: boolean;
  actions: NearActions;
};

export function NearMe({near, places, towns, picking, ready, actions}: NearProps) {
  const {finding, why, forget, locate} = useLocate<Near>({
    chosen: near,
    now: actions.nearNow,
    same: sameStart,
    found: (spot, from) =>
      actions.move(
        {...spot, label: 'where you are', gps: true, setAt: new Date().toISOString()},
        moved(from, spot),
      ),
  });
  useFollow(ready, actions, () => {
    locate(true);
  });
  const on = nearing(near);
  const hint = hintLine({near, towns, finding, why});
  useToday(); // the hint says today, or which day
  const panel = useRef<HTMLDivElement>(null);
  const show = useRef<HTMLButtonElement>(null);
  const tapped = useRef(false);
  // the button that was tapped is gone
  useEffect(() => {
    if (tapped.current) (near.on ? panel : show).current?.focus({preventScroll: true});
    tapped.current = false;
  }, [near.on]);
  function open() {
    tapped.current = true;
    actions.move({on: true});
    if (near.lat === undefined || near.gps) locate();
  }
  function close() {
    tapped.current = true;
    actions.move({on: false});
  }
  if (!near.on)
    return (
      <button id="nearon" ref={show} onClick={open}>
        Show courthouses near me
      </button>
    );
  return (
    <div id="nearin" ref={panel} role="group" aria-label="Courthouses near you" tabIndex={-1}>
      <header>
        <h2>Near you</h2>
        <button id="nearoff" onClick={close}>
          Show all of Ohio
        </button>
      </header>
      <div className="from">
        <label htmlFor="town">From</label>
        <button
          id="me"
          className="mine"
          disabled={finding}
          onClick={() => {
            actions.aim(false);
            locate();
          }}
        >
          {finding ? 'Finding you…' : on && near.gps ? 'Update my location' : 'Use my location'}
        </button>
        <button id="spot" className="tapmap" onClick={() => actions.aim(!picking)}>
          {picking ? 'Cancel' : 'Tap the map'}
        </button>
        <TownBox
          id="town"
          hint="Or type an Ohio town"
          label={near.label ? capitalized(near.label) : ''}
          towns={towns}
          onTown={([label, lat, lng]) => {
            forget();
            actions.move({on: true, lat, lng, label, gps: false, setAt: ''});
          }}
        />
      </div>
      <p id="townhint" className="hint" role="status" hidden={!hint}>
        {hint}
      </p>
      <HowFar miles={near.miles} most={300} slide={200} onMiles={miles => actions.move({miles})}>
        miles
      </HowFar>
      <div>
        <p id="found" role="status">
          {foundLine(near, places, ready)}
        </p>
        <p id="crow" hidden={!on}>
          Straight-line miles. The drive is longer.
        </p>
      </div>
    </div>
  );
}

/* ---------- back in the app ---------- */
function useFollow(ready: boolean, actions: NearActions, look: () => void) {
  // looks again, but only if the phone won't have to ask
  const latest = useRef(look);
  useEffect(() => {
    latest.current = look;
  });
  useEffect(() => {
    if (!ready) return;
    const follow = async () => {
      const {on, gps, setAt} = actions.nearNow();
      if (
        !document.hidden &&
        on &&
        gps &&
        Date.now() - (Date.parse(setAt ?? '') || 0) > 60000 &&
        (await willNotAsk())
      )
        latest.current();
    };
    follow();
    document.addEventListener('visibilitychange', follow);
    return () => document.removeEventListener('visibilitychange', follow);
  }, [ready, actions]);
}
