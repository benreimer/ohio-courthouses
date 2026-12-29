// The county card: the courthouse, your visit with its notes and photos, a second building if there is one, and friends' visits.
// It starts over every time a county is opened. A date or an answer that wasn't used is forgotten, and a note is saved on the way out.
import {useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type RefObject} from 'react';
import {makeVisit} from './visits.ts';
import {buildingFacts, directionsLink} from './directions.ts';
import {shortDate, okDate, today} from './dates.ts';
import {cardSays, factLine, friendsSaid, seenBy, unread} from './cardView.ts';
import {deletePhoto, removeVisit} from './askView.ts';
import {usePicture} from './photos.ts';
import {useToday} from './useToday.ts';
import {Ask} from './Ask.tsx';
import {Safe} from './Safe.tsx';
import type {CardActions} from './actions.ts';
import {courthouse, secondBuilding, type PlaceId} from './ids.ts';
import type {MapsApp} from './directions.ts';
import type {Open} from './state.ts';
import type {Building, County, Friend, Visit} from './types.ts';

export type CardProps = {
  county: County; from: Open['from'];
  visit: Visit | null; second: Visit | null;   // second: yours to the county's other building
  adding: number;                              // photos on their way in
  fact: string;                                // what the search says about it, such as how far away it is
  friends: Friend[]; mapsApp: MapsApp; ready: boolean; trouble: string; actions: CardActions;
};
type Shown = {id: string; label: string; yours: boolean; button: HTMLElement};   // a photo that was tapped, and what to go back to
type OnShow = (photo: Shown) => void;

export function Card(props: CardProps) {
  const {county, from, actions} = props, card = useRef<HTMLElement>(null), [shown, show] = useState<Shown | null>(null);
  useLayoutEffect(() => {   // the page makes room for it, so the last rows of the list can still be reached
    const el = card.current!, room = new ResizeObserver(() => document.body.style.setProperty('--card-h', el.offsetHeight + 'px')); room.observe(el);
    document.body.classList.add('open'); if (from === 'list') el.focus({preventScroll: true});
    return () => { room.disconnect(); document.body.classList.remove('open'); };
  }, [from]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return; if (shown) show(null); else actions.close(); };   // the menu closes itself
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [shown, actions]);
  function erase({id}: Shown) { const here = courthouse(county.fips), v = actions.visitNow(here); if (v) actions.save(here, {...v, p: v.p.filter(p => p !== id)}, {drop: [id]}); show(null); }
  return <>
    <section id="card" ref={card} tabIndex={-1} aria-labelledby="who">
      <button id="x" aria-label="Close" onClick={actions.close}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg></button>
      <Safe part="The card"><Inside {...props} onShow={show}/></Safe>
    </section>
    {shown && <Viewer key={shown.id} photo={shown} county={county.county} card={card} onDelete={erase} onClose={() => show(null)}/>}
  </>;
}

function Inside({county, visit, second, adding, fact, friends, mapsApp, ready, trouble, actions, onShow}: CardProps & {onShow: OnShow}) {
  const id = courthouse(county.fips), id2 = secondBuilding(county.fips), {main, also: [other] = []} = county, pals = friendsSaid(friends, id);
  const way = (b: Building) => ({className: 'go', href: directionsLink(mapsApp, b), target: '_blank', rel: 'noopener'});
  return <>
    <h2 id="who">{main.name}</h2>
    <div className="site">
      <div><p id="where">{`${main.street}, ${main.city}`}</p><p id="fact">{factLine(main, fact)}</p></div>
      <a id="go" {...way(main)}>Directions</a>
    </div>
    <label className="app" htmlFor="app">Directions open in <select id="app" value={mapsApp} onChange={e => actions.useMapsApp(e.target.value)}><option value="apple">Apple Maps</option><option value="google">Google Maps</option><option value="waze">Waze</option></select></label>
    <YourVisit {...{id, county: county.county, visit, ready, trouble, actions}}/>
    {visit && <div id="more">
      <Notes {...{id, visit, actions}}/>
      <Photos {...{id, visit, adding, actions, onShow}}/>
    </div>}
    {other && <div id="also">
      <h3>Also in this county (doesn't change your count)</h3>
      <div><p><b id="name2">{other.name}</b>, <span id="where2">{`${other.street}, ${other.city}`}</span></p><p id="fact2">{buildingFacts(other)}</p></div>
      <p id="seenby">{seenBy(friends, id2)}</p>
      <div className="two"><button id="seen" aria-pressed={!!second} disabled={!ready} onClick={() => actions.save(id2, second ? null : makeVisit(today()))}>{second ? 'Seen ' + shortDate(second.d) : 'Mark this one seen'}</button><a id="go2" {...way(other)}>Directions</a></div>
    </div>}
    {pals && <div id="pals">
      <h3>{pals.heading}</h3>
      {pals.visits.map(v => <article key={v.key}>
        <p><b>{v.name}</b>, {v.date}</p>
        {v.notes && <p>{v.notes}</p>}
        {v.photos.length > 0 && <div className="shots">{v.photos.map(p => <Thumb key={p.id} {...p} gone="Not available" yours={false} onShow={onShow}/>)}</div>}
      </article>)}
    </div>}
  </>;
}

/* ---------- the date, and Mark or Remove ---------- */
function YourVisit({id, county, visit, ready, trouble, actions}: Pick<CardProps, 'visit' | 'ready' | 'trouble' | 'actions'> & {id: PlaceId; county: string}) {
  const [typed, setTyped] = useState<{date: string; over?: string} | null>(null);   // a date that isn't saved yet, and the one it was typed over
  const [asking, ask] = useState(false), [removed, setRemoved] = useState<Visit | null>(null), day = useToday();
  const own = typed && typed.over === visit?.d ? typed.date : null, date = own ?? visit?.d ?? day;
  const keep = async (v: Visit) => { if (await actions.save(id, v)) setTyped(t => t?.date === v.d ? null : t); };
  function pick(date: string) {
    const v = actions.visitNow(id); setTyped({date, over: v?.d}); setRemoved(null);
    if (v && okDate(date) && date !== v.d) keep({...v, d: date});
  }
  function mark() { const d = own ?? today(); if (!okDate(d)) return; setRemoved(null); keep(makeVisit(d)); }
  function remove() {
    const v = actions.visitNow(id); ask(false); if (!v) return; setTyped(null); setRemoved(v.p.length ? null : v); actions.save(id, null, {drop: v.p});   // photos are gone for good, so there is nothing to undo
  }
  function undo() { setTyped(null); if (removed) actions.save(id, removed); }
  const say = cardSays({ready, trouble, visit, typed: own, removed: !!removed});
  return <>
    <div className="act">
      <label htmlFor="date">Date visited<input id="date" type="date" max={day} value={date} disabled={!ready} onChange={e => pick(e.target.value)}/></label>
      {visit ? <button id="drop" disabled={!ready} onClick={() => { actions.finishTyping(); ask(true); }}>Remove visit</button> : <button id="mark" disabled={!ready} onClick={mark}>Mark visited</button>}
    </div>
    <p id="say" role="status">{say.text}{say.undo && <> <button id="back" onClick={undo}>Undo</button></>}</p>
    {asking && visit && <Ask question={removeVisit(county, visit)} onYes={remove} onNo={() => ask(false)}/>}
  </>;
}

/* ---------- notes and photos ---------- */
function Notes({id, visit, actions}: {id: PlaceId; visit: Visit; actions: CardActions}) {
  const [typed, setTyped] = useState<string | null>(null), box = useRef<HTMLTextAreaElement>(null), text = typed ?? visit.n;   // typed: words the phone doesn't have yet
  useLayoutEffect(() => { const t = box.current!; t.style.height = 'auto'; t.style.height = Math.min(220, t.scrollHeight + 2) + 'px'; }, [text]);
  useEffect(() => () => { actions.leaveNote(); }, [actions]);
  function type(e: ChangeEvent<HTMLTextAreaElement>) { const t = e.target.value; setTyped(t); actions.typeNote(id, t, saved => setTyped(now => now === saved ? null : now)); }
  return <label className="t" htmlFor="notes">Notes<textarea id="notes" ref={box} rows={2} maxLength={5000} placeholder="What stood out?" value={text} onChange={type} onBlur={actions.finishTyping}/></label>;
}
function Photos({id, visit, adding, actions, onShow}: {id: PlaceId; visit: Visit; adding: number; actions: CardActions; onShow: OnShow}) {
  const [bad, setBad] = useState(0), n = visit.p.length;
  async function chosen(e: ChangeEvent<HTMLInputElement>) { const files = [...e.target.files ?? []]; e.target.value = ''; setBad(0); setBad(await actions.addPhotos(id, files)); }
  return <>
    <div id="pics" role="group" aria-label="Photos">
      <label id="add" htmlFor="file">Add photos<input id="file" type="file" accept="image/*" multiple onChange={chosen}/></label>
      {visit.p.map((p, i) => <Thumb key={p} id={p} label={`Photo ${i + 1} of ${n}`} gone="Photo not available" yours onShow={onShow}/>)}
      {adding > 0 && <span><em>Saving…</em></span>}
    </div>
    <p id="oops" role="status" hidden={!bad}>{unread(bad)}</p>
  </>;
}
function Thumb({id, label, gone, yours, onShow}: {id: string; label: string; gone: string; yours: boolean; onShow: OnShow}) {
  const url = usePicture(id), [broken, setBroken] = useState(false);
  return <button data-p={id} aria-label={label} onClick={e => onShow({id, label, yours, button: e.currentTarget})}>{url === null || broken ? yours ? <em>{gone}</em> : gone : <img alt="" src={url || undefined} onError={() => setBroken(true)}/>}</button>;
}

/* ---------- one photo, as big as the screen ---------- */
function Viewer({photo, county, card, onDelete, onClose}: {photo: Shown; county: string; card: RefObject<HTMLElement | null>; onDelete: (photo: Shown) => void; onClose: () => void}) {
  const url = usePicture(photo.id), [asking, ask] = useState(false), box = useRef<HTMLElement>(null);
  useEffect(() => { box.current!.focus(); return () => (photo.button.isConnected ? photo.button : card.current)?.focus({preventScroll: true}); }, [photo, card]);
  return <section id="big" ref={box} role="dialog" aria-modal="true" aria-label="Photo" tabIndex={-1}>
    <img id="bigimg" alt={photo.label} src={url || undefined}/>
    <div>{photo.yours && <button id="bin" onClick={() => ask(true)}>Delete photo</button>}<button id="shut" onClick={onClose}>Close</button></div>
    {asking && <Ask question={deletePhoto(county, photo.label)} onYes={() => onDelete(photo)} onNo={() => ask(false)}/>}
  </section>;
}
