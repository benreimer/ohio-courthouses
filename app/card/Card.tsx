// The card of a place: where it is, your visit with its notes and photos, a second building if
// there is one, and friends' visits.
// It starts over every time a place is opened. A date or an answer that wasn't used is forgotten,
// and a note is saved on the way out.
// Its name and × stay at the top while the rest scrolls.
import {useEffect, useLayoutEffect, useRef, useState, type ChangeEvent} from 'react';
import {makeVisit, NOTE_LENGTH} from '../places/visits.ts';
import {buildingFacts, directionsLink} from '../places/directions.ts';
import {okDate, shortDate, today} from '../shared/dates.ts';
import {cardSays, factLine, friendsSaid, seenBy, WEBSITE} from './cardView.ts';
import {askRemoveVisit} from '../ui/askView.ts';
import {Photos, Thumb, Viewer, type OnShow, type Shown} from './PhotoViews.tsx';
import {useToday} from '../ui/useToday.ts';
import {Ask} from '../ui/Ask.tsx';
import {BadgeRow} from '../numbers/BadgeRow.tsx';
import {Bar} from '../ui/Bar.tsx';
import {MapsMenu} from '../places/MapsMenu.tsx';
import {Safe} from '../ui/Safe.tsx';
import {calledOf} from '../places/lists.ts';
import type {CardActions} from './cardActions.ts';
import type {Badge} from '../numbers/badges.ts';
import {secondBuilding, type PlaceId} from '../shared/ids.ts';
import type {Building, Friend, MapsApp, Open, Site, Visit} from '../shared/types.ts';

export type CardProps = {
  site: Site;
  from: Open['from'];
  visit: Visit | null;
  second: Visit | null; // second: yours to its second building
  adding: number; // photos on their way in
  fact: string; // what the search says about it, such as how far away it is
  earned: Badge[]; // since it was opened
  total: number; // how many courthouses there are
  friends: Friend[];
  mapsApp: MapsApp;
  ready: boolean;
  trouble: string;
  actions: CardActions;
};

export function Card(props: CardProps) {
  const {site, from, actions} = props;
  const card = useRef<HTMLElement>(null);
  const [shown, show] = useState<Shown | null>(null);
  useLayoutEffect(() => {
    // the page makes room for it, so the last rows of the list can still be reached
    const el = card.current!;
    const room = new ResizeObserver(() =>
      document.body.style.setProperty('--card-h', el.offsetHeight + 'px'),
    );
    room.observe(el);
    document.body.classList.add('open');
    if (from === 'list') el.focus({preventScroll: true});
    return () => {
      room.disconnect();
      document.body.classList.remove('open');
    };
  }, [from]);
  useEffect(() => {
    // a photo, a question and the menu close themselves
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]'))
        actions.close();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [actions]);
  function erase({id}: Shown) {
    const here = site.id;
    const v = actions.visitNow(here);
    if (v) actions.save(here, {...v, photoIds: v.photoIds.filter(p => p !== id)}, {drop: [id]});
    show(null);
  }
  return (
    <>
      <section id="card" ref={card} tabIndex={-1} aria-labelledby="who">
        <Bar title={site.main.name} titleId="who" closeId="x" onClose={actions.close} />
        <Safe part="The card">
          <Inside {...props} onShow={show} />
        </Safe>
      </section>
      {shown && (
        <Viewer
          key={shown.id}
          photo={shown}
          called={calledOf(site)}
          card={card}
          onDelete={erase}
          onClose={() => show(null)}
        />
      )}
    </>
  );
}

function Inside({
  site,
  visit,
  second,
  adding,
  fact,
  earned,
  total,
  friends,
  mapsApp,
  ready,
  trouble,
  actions,
  onShow,
}: CardProps & {onShow: OnShow}) {
  const {id, main, about, also: [other] = []} = site;
  const id2 = secondBuilding(id);
  const pals = friendsSaid(friends, id);
  const way = (b: Building) => ({
    className: 'go',
    href: directionsLink(mapsApp, b),
    target: '_blank',
    rel: 'noopener',
  });
  return (
    <>
      <div className="site">
        <div>
          <p id="where">{`${main.street}, ${main.city}`}</p>
          <p id="fact">{factLine(site, fact)}</p>
        </div>
        <a id="go" {...way(main)}>
          Directions
        </a>
      </div>
      {about && (
        <div id="history">
          <p>{about.text}</p>
          <p>
            {about.open}{' '}
            <a id="web" href={about.web} target="_blank" rel="noopener">
              {WEBSITE}
            </a>
          </p>
        </div>
      )}
      <label className="app" htmlFor="app">
        Directions open in <MapsMenu id="app" mapsApp={mapsApp} actions={actions} />
      </label>
      <YourVisit {...{id, called: calledOf(site), visit, ready, trouble, actions}} />
      <div id="earned" role="status">
        {earned.length > 0 && (
          <>
            <h3>{earned.length > 1 ? 'New badges' : 'New badge'}</h3>
            <ul>
              {earned.map(b => (
                <BadgeRow key={b.id} badge={b} total={total} />
              ))}
            </ul>
          </>
        )}
      </div>
      {visit && (
        <div id="more">
          <Notes {...{id, visit, actions}} />
          <Photos {...{id, visit, adding, actions, onShow}} />
        </div>
      )}
      {other && (
        <div id="also">
          <h3>Also in this county (doesn't change your count)</h3>
          <div>
            <p>
              <b id="name2">{other.name}</b>,{' '}
              <span id="where2">{`${other.street}, ${other.city}`}</span>
            </p>
            <p id="fact2">{buildingFacts(other)}</p>
          </div>
          <p id="seenby">{seenBy(friends, id2)}</p>
          <div className="two">
            <button
              id="seen"
              aria-pressed={!!second}
              disabled={!ready}
              onClick={() => actions.save(id2, second ? null : makeVisit(today()))}
            >
              {second ? 'Seen ' + shortDate(second.visitedOn) : 'Mark this one seen'}
            </button>
            <a id="go2" {...way(other)}>
              Directions
            </a>
          </div>
        </div>
      )}
      {pals && (
        <div id="pals">
          <h3>{pals.heading}</h3>
          {pals.visits.map(v => (
            <article key={v.key} className={v.color}>
              <p>
                <b>{v.name}</b>, {v.date}
              </p>
              {v.notes && <p>{v.notes}</p>}
              {v.photos.length > 0 && (
                <div className="shots">
                  {v.photos.map(p => (
                    <Thumb key={p.id} {...p} gone="Not available" yours={false} onShow={onShow} />
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

/* ---------- the date, and Mark or Remove ---------- */
function YourVisit({
  id,
  called,
  visit,
  ready,
  trouble,
  actions,
}: Pick<CardProps, 'visit' | 'ready' | 'trouble' | 'actions'> & {id: PlaceId; called: string}) {
  // a date that isn't saved yet, and the one it was typed over
  const [typed, setTyped] = useState<{date: string; over?: string} | null>(null);
  const [asking, ask] = useState(false);
  const [removed, setRemoved] = useState<Visit | null>(null);
  const day = useToday();
  const own = typed && typed.over === visit?.visitedOn ? typed.date : null;
  const date = own ?? visit?.visitedOn ?? day;
  const keep = async (v: Visit) => {
    if (await actions.save(id, v)) setTyped(t => (t?.date === v.visitedOn ? null : t));
  };
  function pick(date: string) {
    const v = actions.visitNow(id);
    setTyped({date, over: v?.visitedOn});
    setRemoved(null);
    if (v && okDate(date) && date !== v.visitedOn) keep({...v, visitedOn: date});
  }
  function mark() {
    const d = own ?? today();
    if (!okDate(d)) return;
    setRemoved(null);
    keep(makeVisit(d));
  }
  function remove() {
    const v = actions.visitNow(id);
    ask(false);
    if (!v) return;
    setTyped(null);
    setRemoved(v.photoIds.length ? null : v);
    // photos are gone for good, so there is nothing to undo
    actions.save(id, null, {drop: v.photoIds});
  }
  function undo() {
    setTyped(null);
    if (removed) actions.save(id, removed);
  }
  const say = cardSays({ready, trouble, visit, typed: own, removed: !!removed});
  return (
    <>
      <div className="act">
        <label htmlFor="date">
          Date visited
          <input
            id="date"
            type="date"
            max={day}
            value={date}
            disabled={!ready}
            onChange={e => pick(e.target.value)}
          />
        </label>
        {visit ? (
          <button
            id="drop"
            disabled={!ready}
            onClick={() => {
              actions.finishTyping();
              ask(true);
            }}
          >
            Remove visit
          </button>
        ) : (
          <button id="mark" disabled={!ready} onClick={mark}>
            Mark visited
          </button>
        )}
      </div>
      <p id="say" role="status">
        {say.text}
        {say.undo && (
          <>
            {' '}
            <button id="back" onClick={undo}>
              Undo
            </button>
          </>
        )}
      </p>
      {asking && visit && (
        <Ask question={askRemoveVisit(called, visit)} onYes={remove} onNo={() => ask(false)} />
      )}
    </>
  );
}

/* ---------- notes ---------- */
function Notes({id, visit, actions}: {id: PlaceId; visit: Visit; actions: CardActions}) {
  const [typed, setTyped] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const text = typed ?? visit.notes; // typed: words the phone doesn't have yet
  useLayoutEffect(() => {
    const t = box.current!;
    t.style.height = 'auto';
    t.style.height = Math.min(220, t.scrollHeight + 2) + 'px';
  }, [text]);
  useEffect(
    () => () => {
      actions.leaveNote();
    },
    [actions],
  );
  function type(e: ChangeEvent<HTMLTextAreaElement>) {
    const t = e.target.value;
    setTyped(t);
    actions.typeNote(id, t, saved => setTyped(now => (now === saved ? null : now)));
  }
  return (
    <label className="t" htmlFor="notes">
      Notes
      <textarea
        id="notes"
        ref={box}
        rows={2}
        maxLength={NOTE_LENGTH}
        placeholder="What stood out?"
        value={text}
        onChange={type}
        onBlur={actions.finishTyping}
      />
    </label>
  );
}
