// Your trips: the list of them, the buttons that rename or remove one, and the one that saves the
// trip that is open.
import {useState, type ReactNode} from 'react';
import {Ask} from '../ui/Ask.tsx';
import {NameForm} from '../ui/NameForm.tsx';
import {askRemoveTrip} from '../ui/askView.ts';
import type {TripId} from '../shared/ids.ts';
import {named} from '../shared/names.ts';
import {CUSTOM} from '../routing/route.ts';
import {MAKING_TRIP, NOT_KEPT, NOT_SAVED_YET} from './routeView.ts';
import {
  IN_BACKUPS,
  nameTaken,
  newestFirst,
  progress,
  RECALCULATE,
  removedTrip,
  suggestName,
  TRIP_SAVED,
  tripNotSaved,
  upNext,
} from './savedTripsView.ts';
import {doneLine, stopsOn, tripLine} from './tripView.ts';
import type {TripActions} from './tripActions.ts';
import type {Place} from '../places/places.ts';
import type {OneWay, SavedTrip, State, Trip} from '../shared/types.ts';

/* ---------- one of them ---------- */
type RemoveProps = {
  id?: string; // only for the one that is open, because the list has many
  name: string;
  done: string; // how far it got
  onRemove: () => void;
};
export function RemoveTrip({id, name, done, onRemove}: RemoveProps) {
  const [asking, ask] = useState(false);
  return (
    <>
      <button id={id} aria-label={id ? undefined : `Remove ${name}`} onClick={() => ask(true)}>
        Remove
      </button>
      {asking && (
        <Ask
          question={askRemoveTrip(name, done)}
          onYes={() => {
            ask(false);
            onRemove();
          }}
          onNo={() => ask(false)}
        />
      )}
    </>
  );
}
// another order can save a lot of driving, and the stops stay the same
type AgainProps = {
  id: TripId;
  say: (text: string) => void;
  actions: Pick<TripActions, 'recalculate'>;
};
function Recalculate({id, say, actions}: AgainProps) {
  const [busy, setBusy] = useState(false);
  async function go() {
    if (busy) return;
    setBusy(true);
    say('');
    const told = await actions.recalculate(id);
    setBusy(false);
    if (told) say(told);
  }
  // not disabled, because then a keyboard would lose its place while it waits
  return (
    <button id="redo" aria-disabled={busy} onClick={go}>
      {busy ? MAKING_TRIP : RECALCULATE}
    </button>
  );
}
type OwnTripProps = {
  trip: SavedTrip;
  done: string;
  others: readonly SavedTrip[];
  isOpen?: boolean; // or else it is in the list
  naming: boolean; // the form for its name is there, in place of the buttons
  onNaming: (on: boolean) => void;
  say: (text: string) => void;
  actions: Pick<TripActions, 'rename' | 'remove'>;
  children?: ReactNode; // more buttons, before the one that removes it
};
function OwnTrip({
  trip,
  done,
  others,
  isOpen,
  naming,
  onNaming,
  say,
  actions,
  children,
}: OwnTripProps) {
  const {id, name} = trip;
  // the button that opened the form gets the focus again
  const [back, setBack] = useState(false);
  function close() {
    setBack(true);
    onNaming(false);
  }
  async function rename(n: string): Promise<string> {
    const other = named(others, n);
    if (other && other.id !== id) return nameTaken(other.name);
    const saved = await actions.rename(id, n);
    if (!saved.ok) return tripNotSaved(saved.why);
    close();
    return '';
  }
  async function remove() {
    const gone = await actions.remove(id);
    say(gone.ok ? removedTrip(name) : tripNotSaved(gone.why));
  }
  if (naming)
    return (
      <NameForm
        id="own"
        ask="New name"
        hint=""
        go="Save"
        placeholder="Trip name"
        first={name}
        onName={rename}
        onCancel={close}
      />
    );
  return (
    <div className="owned">
      <button
        id={isOpen ? 'retitle' : undefined}
        aria-label={isOpen ? undefined : `Rename ${name}`}
        autoFocus={back}
        onClick={() => {
          say('');
          onNaming(true);
        }}
      >
        Rename
      </button>
      {children}
      <RemoveTrip id={isOpen ? 'untrip' : undefined} {...{name, done}} onRemove={remove} />
    </div>
  );
}

/* ---------- the list ---------- */
export type YourTripsProps = {
  mine: readonly SavedTrip[]; // the ones on the list that is open
  savedTrips: State['savedTrips']; // all of them, because no two have the same name
  custom: OneWay | null; // the last custom one, until it is saved
  places: readonly Place[];
  ready: boolean;
  say: (text: string) => void;
  actions: Pick<TripActions, 'open' | 'rename' | 'remove' | 'forget'>;
};
export function YourTrips({mine, savedTrips, custom, places, ready, say, actions}: YourTripsProps) {
  const [naming, setNaming] = useState<TripId | null>(null); // one at a time
  const all = newestFirst(mine);
  const others = [...savedTrips.values()];
  if (!custom && !all.length) return null;
  return (
    <section aria-labelledby="yours">
      <h3 id="yours">Your trips</h3>
      <ul id="mytrips" className="trips">
        {custom && <Unsaved trip={custom} {...{places, ready, say, actions}} />}
        {all.map(t => {
          const stops = stopsOn(t, places);
          return (
            <li key={t.id} className="own">
              <button onClick={() => actions.open(t.id)}>
                <b>{t.name}</b>
                {ready && (
                  <>
                    <span>{progress(stops, t)}</span>
                    <span>{upNext(stops)}</span>
                  </>
                )}
              </button>
              <OwnTrip
                trip={t}
                done={progress(stops, t)}
                others={others}
                naming={naming === t.id}
                onNaming={on => setNaming(on ? t.id : null)}
                {...{say, actions}}
              />
            </li>
          );
        })}
      </ul>
      {all.length > 0 && (
        <p id="tripsmall" className="small">
          {IN_BACKUPS}
        </p>
      )}
    </section>
  );
}
type UnsavedProps = Pick<YourTripsProps, 'places' | 'ready' | 'say' | 'actions'> & {trip: OneWay};
function Unsaved({trip, places, ready, say, actions}: UnsavedProps) {
  const done = doneLine(stopsOn(trip, places));
  return (
    <li className="own">
      <button id="lastcustom" onClick={() => actions.open(trip.id)}>
        <b>{trip.name}</b>
        <span>{tripLine(trip)}</span>
        {ready && <span>{done}</span>}
        <em className="unsaved">{NOT_SAVED_YET}</em>
        <span>{NOT_KEPT}</span>
      </button>
      <div className="owned">
        <RemoveTrip
          name={trip.name}
          done={done}
          onRemove={() => {
            actions.forget();
            say(removedTrip(trip.name));
          }}
        />
      </div>
    </li>
  );
}

/* ---------- the trip that is open ---------- */
export type KeepTripProps = {
  trip: Trip;
  own: SavedTrip | undefined; // the same one, if it is saved
  done: string;
  savedTrips: State['savedTrips'];
  ready: boolean;
  say: (text: string) => void;
  actions: Pick<TripActions, 'save' | 'rename' | 'remove' | 'route' | 'recalculate'>;
};
// children: what the trip takes, between the word that it isn't saved and the buttons
export function KeepTrip({
  trip,
  own,
  done,
  savedTrips,
  ready,
  say,
  actions,
  children,
}: KeepTripProps & {children: ReactNode}) {
  const [naming, setNaming] = useState(false);
  const [back, setBack] = useState(false); // to the button that opened the form
  const others = [...savedTrips.values()];
  const custom = trip.id === CUSTOM;
  async function save(n: string): Promise<string> {
    const other = named(others, n);
    if (other) return nameTaken(other.name);
    const saved = await actions.save(n);
    if (!saved.ok) return tripNotSaved(saved.why);
    say(TRIP_SAVED);
    setNaming(false);
    return '';
  }
  return (
    <>
      <div>
        {custom && (
          <p id="unsaved" className="unsaved">
            {NOT_SAVED_YET}
          </p>
        )}
        {children}
      </div>
      {own ? (
        <OwnTrip trip={own} isOpen onNaming={setNaming} {...{done, others, naming, say, actions}}>
          {own.way && <Recalculate id={own.id} {...{say, actions}} />}
        </OwnTrip>
      ) : naming ? (
        <NameForm
          id="own"
          ask="Name this trip"
          hint={IN_BACKUPS}
          go="Save"
          placeholder="Trip name"
          first={suggestName(trip, others)}
          replace
          onName={save}
          onCancel={() => {
            setBack(true);
            setNaming(false);
          }}
        />
      ) : (
        <div className="owned">
          <button
            id="keep"
            className={custom ? 'main' : undefined}
            autoFocus={back}
            disabled={!ready}
            onClick={() => {
              say('');
              setNaming(true);
            }}
          >
            Save this trip
          </button>
          {custom && (
            <button id="reroute" onClick={() => actions.route(trip.way)}>
              Change it
            </button>
          )}
        </div>
      )}
    </>
  );
}
