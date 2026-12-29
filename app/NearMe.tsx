// Near me: a starting point and a distance. The starting point is the phone's own location, a town, or a tap on the map.
// It stays on this phone and is left out of backups.
import {useEffect, useRef, useState, type KeyboardEvent} from 'react';
import {cap, findTowns} from './logic.js';
import {findMe, willNotAsk} from './location.ts';
import {foundLine, hintLine, moved, sameStart} from './nearView.ts';
import {nearing} from './places.ts';
import {useToday} from './useToday.ts';
import type {NearActions} from './actions.ts';
import type {Near, Town} from './state.ts';
import type {Place} from './listView.ts';
export type NearProps = {near: Near; places: Place[]; towns: readonly Town[]; picking: boolean; ready: boolean; actions: NearActions};

export function NearMe({near, places, towns, picking, ready, actions}: NearProps) {
  const {finding, snag, setSnag, locate} = useLocate(near, ready, actions), on = nearing(near), hint = hintLine({near, towns, finding, snag}); useToday();   // the hint says today, or which day
  const panel = useRef<HTMLDivElement>(null), show = useRef<HTMLButtonElement>(null), tapped = useRef(false);
  useEffect(() => { if (tapped.current) (near.on ? panel : show).current?.focus({preventScroll: true}); tapped.current = false; }, [near.on]);   // the button that was tapped is gone
  function open() { tapped.current = true; setSnag(''); actions.move({on: true}); if (near.lat === undefined || near.gps) locate(); }
  function close() { tapped.current = true; actions.move({on: false}); }
  if (!near.on) return <button id="nearon" ref={show} onClick={open}>Show courthouses near me</button>;
  return <div id="nearin" ref={panel} role="group" aria-label="Courthouses near you" tabIndex={-1}>
    <header><h2>Near you</h2><button id="nearoff" onClick={close}>Show all of Ohio</button></header>
    <div className="from">
      <label htmlFor="town">From</label>
      <button id="me" disabled={finding} onClick={() => { actions.aim(false); locate(); }}>{finding ? 'Finding you…' : on && near.gps ? 'Update my location' : 'Use my location'}</button>
      <button id="spot" onClick={() => { actions.aim(!picking); if (!picking) scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); }}>{picking ? 'Cancel' : 'Tap the map'}</button>
      <TownBox label={near.label ? cap(near.label) : ''} towns={towns} onTown={([label, lat, lng]) => { setSnag(''); actions.move({on: true, lat, lng, label, gps: false, setAt: ''}); }}/>
    </div>
    <p id="hint" role="status" hidden={!hint}>{hint}</p>
    <Distance miles={near.miles} onMiles={miles => actions.move({miles})}/>
    <div><p id="found" role="status">{foundLine(near, places, ready)}</p><p id="crow" hidden={!on}>Straight-line miles. The drive is longer.</p></div>
  </div>;
}

/* ---------- where the phone is ---------- */
function useLocate(near: Near, ready: boolean, actions: NearActions) {
  const [finding, setFinding] = useState(false), [snag, set] = useState({text: '', near}), busy = useRef(false);
  const setSnag = (text: string) => set({text, near: actions.nearNow()});
  async function locate(quiet = false) {   // quiet: don't show a failure, because nobody tapped anything
    if (busy.current) return; const from = actions.nearNow(); busy.current = true; setFinding(true); setSnag('');
    const still = () => sameStart(from, actions.nearNow());   // or else another place was chosen in the meantime, and that one stays
    try { const spot = await findMe(); if (still()) actions.move({...spot, label: 'where you are', gps: true, setAt: new Date().toISOString()}, moved(from, spot)); }
    catch (e) { if (!quiet && still()) setSnag((e as Error).message); }
    busy.current = false; setFinding(false);
  }
  const latest = useRef(locate); useEffect(() => { latest.current = locate; });
  useEffect(() => {   // back in the app: look again, but only if the phone won't have to ask
    if (!ready) return;
    const follow = async () => { const {on, gps, setAt} = actions.nearNow(); if (!document.hidden && on && gps && Date.now() - (Date.parse(setAt ?? '') || 0) > 60000 && await willNotAsk()) latest.current(true); };
    follow(); document.addEventListener('visibilitychange', follow); return () => document.removeEventListener('visibilitychange', follow);
  }, [ready, actions]);
  return {finding, snag: sameStart(snag.near, near) ? snag.text : '', setSnag, locate};   // a problem is forgotten once there is another starting point
}

/* ---------- a town ---------- */
function TownBox({label, towns, onTown}: {label: string; towns: readonly Town[]; onTown: (town: Town) => void}) {
  const [typed, setTyped] = useState<string | null>(null), [open, setOpen] = useState(false), [at, setAt] = useState(0), box = useRef<HTMLInputElement>(null);   // at: the town that Enter would choose
  const found: readonly Town[] | null = open && typed !== null ? findTowns(towns, typed) : null, hits = found ?? [];
  const choose = (town: Town | undefined) => { if (!town) return; box.current!.blur(); onTown(town); };
  function key(e: KeyboardEvent) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? hits.length - 1 : 0;
    if (e.key === 'Enter') { e.preventDefault(); choose(hits[at]); }
    else if (step && hits.length) { e.preventDefault(); setAt((at + step) % hits.length); }
    else if (e.key === 'Escape' && found) { e.preventDefault(); setOpen(false); }
  }
  return <>
    <input id="town" ref={box} type="text" placeholder="Or type an Ohio town" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" role="combobox" aria-autocomplete="list" aria-expanded={!!found} aria-controls="hits" aria-describedby="hint" aria-activedescendant={hits.length ? 'hit' + at : undefined}
      value={typed ?? label} onFocus={() => box.current!.select()} onChange={e => { setTyped(e.target.value); setOpen(true); setAt(0); }} onBlur={() => { setTyped(null); setOpen(false); }} onKeyDown={key}/>
    <ul id="hits" role="listbox" aria-label="Towns" hidden={!found} onMouseDown={e => e.preventDefault()}>{/* so the keyboard stays until a town is chosen */}
      {hits.map((t, i) => <li key={i} id={'hit' + i} role="option" aria-selected={i === at} onClick={() => choose(t)}>{t[0]}</li>)}
      {found && !hits.length && <li className="no">No town by that name here. Try a bigger one nearby, or use the map.</li>}
    </ul>
  </>;
}

/* ---------- how far ---------- */
function Distance({miles, onMiles}: {miles: number; onMiles: (miles: number) => void}) {
  const [typed, setTyped] = useState<string | null>(null), box = useRef<HTMLInputElement>(null);
  function type(text: string) { setTyped(text); const n = Math.round(+text); if (n >= 1 && n <= 300) onMiles(n); }
  function done() { if (typed && +typed > 300) onMiles(300); setTyped(null); }
  return <div className="reach">
    <label htmlFor="miles">Within</label>
    <input id="slide" type="range" min="5" max="200" step="5" aria-label="Distance in miles" aria-valuetext={miles + ' miles'} value={miles} onChange={e => onMiles(+e.target.value)}/>
    <input id="miles" ref={box} type="number" inputMode="numeric" min="1" max="300" value={typed ?? miles} onFocus={() => box.current!.select()} onChange={e => type(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') box.current!.blur(); }}/>
    <span>miles</span>
  </div>;
}
