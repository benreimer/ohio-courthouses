// Near me: a starting point and a distance. The starting point is the phone's own
// location, a town, or a tap on the map.
// It stays on this phone and is left out of backups.
import {useEffect, useRef, useState, type KeyboardEvent} from 'react';
import {findTowns} from './distance.ts';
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
          disabled={finding}
          onClick={() => {
            actions.aim(false);
            locate();
          }}
        >
          {finding ? 'Finding you…' : on && near.gps ? 'Update my location' : 'Use my location'}
        </button>
        <button id="spot" onClick={() => actions.aim(!picking)}>
          {picking ? 'Cancel' : 'Tap the map'}
        </button>
        <TownBox
          label={near.label ? capitalized(near.label) : ''}
          towns={towns}
          onTown={([label, lat, lng]) => {
            forget();
            actions.move({on: true, lat, lng, label, gps: false, setAt: ''});
          }}
        />
      </div>
      <p id="hint" role="status" hidden={!hint}>
        {hint}
      </p>
      <Distance miles={near.miles} onMiles={miles => actions.move({miles})} />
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

/* ---------- a town ---------- */
function TownBox({
  label,
  towns,
  onTown,
}: {
  label: string;
  towns: readonly Town[];
  onTown: (town: Town) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLInputElement>(null); // at: the town that Enter would choose
  const found: readonly Town[] | null = open && typed !== null ? findTowns(towns, typed) : null;
  const hits = found ?? [];
  const choose = (town: Town | undefined) => {
    if (!town) return;
    box.current!.blur();
    onTown(town);
  };
  function key(e: KeyboardEvent) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? hits.length - 1 : 0;
    if (e.key === 'Enter') {
      e.preventDefault();
      choose(hits[at]);
    } else if (step && hits.length) {
      e.preventDefault();
      setAt((at + step) % hits.length);
    } else if (e.key === 'Escape' && found) {
      e.preventDefault();
      setOpen(false);
    }
  }
  return (
    <>
      <input
        id="town"
        ref={box}
        type="text"
        placeholder="Or type an Ohio town"
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="done"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={!!found}
        aria-controls="hits"
        aria-describedby="hint"
        aria-activedescendant={hits.length ? 'hit' + at : undefined}
        value={typed ?? label}
        onFocus={() => box.current!.select()}
        onChange={e => {
          setTyped(e.target.value);
          setOpen(true);
          setAt(0);
        }}
        onBlur={() => {
          setTyped(null);
          setOpen(false);
        }}
        onKeyDown={key}
      />
      <ul
        id="hits"
        role="listbox"
        aria-label="Towns"
        hidden={!found}
        onMouseDown={e => e.preventDefault()}
      >
        {/* so the keyboard stays until a town is chosen */}
        {hits.map((t, i) => (
          <li
            key={i}
            id={'hit' + i}
            role="option"
            aria-selected={i === at}
            onClick={() => choose(t)}
          >
            {t[0]}
          </li>
        ))}
        {found && !hits.length && (
          <li className="no">
            No town by that name here. Try a bigger one nearby, or use the map.
          </li>
        )}
      </ul>
    </>
  );
}

/* ---------- how far ---------- */
function Distance({miles, onMiles}: {miles: number; onMiles: (miles: number) => void}) {
  const [typed, setTyped] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  function type(text: string) {
    setTyped(text);
    const n = Math.round(+text);
    if (n >= 1 && n <= 300) onMiles(n);
  }
  function done() {
    if (typed && +typed > 300) onMiles(300);
    setTyped(null);
  }
  return (
    <div className="reach">
      <label htmlFor="miles">Within</label>
      <input
        id="slide"
        type="range"
        min="5"
        max="200"
        step="5"
        aria-label="Distance in miles"
        aria-valuetext={miles + ' miles'}
        value={miles}
        onChange={e => onMiles(+e.target.value)}
      />
      <input
        id="miles"
        ref={box}
        type="number"
        inputMode="numeric"
        min="1"
        max="300"
        value={typed ?? miles}
        onFocus={() => box.current!.select()}
        onChange={e => type(e.target.value)}
        onBlur={done}
        onKeyDown={e => {
          if (e.key === 'Enter') box.current!.blur();
        }}
      />
      <span>miles</span>
    </div>
  );
}
