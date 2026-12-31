// Saved trips: the list of them, the buttons that rename or remove one, and the one that saves the
// trip that is open.
import {useState} from 'react';
import {Ask} from './Ask.tsx';
import {NameForm} from './NameForm.tsx';
import {askRemoveTrip} from './askView.ts';
import type {TripId} from './ids.ts';
import {named} from './names.ts';
import {CUSTOM} from './routes.ts';
import {NOT_SAVED_YET} from './routeView.ts';
import {
  IN_BACKUPS,
  nameTaken,
  newestFirst,
  progress,
  removedTrip,
  suggestName,
  TRIP_SAVED,
  upNext,
} from './savedTripsView.ts';
import {stopsOn} from './tripView.ts';
import type {TripActions} from './actions.ts';
import type {Place} from './places.ts';
import type {SavedTrip, State, Trip} from './types.ts';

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
type OwnTripProps = {
  trip: SavedTrip;
  done: string;
  others: readonly SavedTrip[];
  isOpen?: boolean; // or else it is in the list
  naming: boolean; // the form for its name is there, in place of the buttons
  onNaming: (on: boolean) => void;
  say: (text: string) => void;
  actions: Pick<TripActions, 'rename' | 'remove'>;
};
function OwnTrip({trip, done, others, isOpen, naming, onNaming, say, actions}: OwnTripProps) {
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
    const why = await actions.rename(id, n);
    if (!why) close();
    return why;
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
      <RemoveTrip
        id={isOpen ? 'untrip' : undefined}
        {...{name, done}}
        onRemove={async () => say((await actions.remove(id)) || removedTrip(name))}
      />
    </div>
  );
}

/* ---------- the list ---------- */
export type YourTripsProps = {
  savedTrips: State['savedTrips'];
  places: readonly Place[];
  ready: boolean;
  say: (text: string) => void;
  actions: Pick<TripActions, 'open' | 'rename' | 'remove'>;
};
export function YourTrips({savedTrips, places, ready, say, actions}: YourTripsProps) {
  const [naming, setNaming] = useState<TripId | null>(null); // one at a time
  const all = newestFirst(savedTrips);
  return (
    <section aria-labelledby="yours">
      <h3 id="yours">Your trips</h3>
      <ul id="mytrips" className="trips">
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
                others={all}
                naming={naming === t.id}
                onNaming={on => setNaming(on ? t.id : null)}
                {...{say, actions}}
              />
            </li>
          );
        })}
      </ul>
      <p id="tripsmall" className="small">
        {IN_BACKUPS}
      </p>
    </section>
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
  actions: Pick<TripActions, 'save' | 'rename' | 'remove' | 'route'>;
};
export function KeepTrip({trip, own, done, savedTrips, ready, say, actions}: KeepTripProps) {
  const [naming, setNaming] = useState(false);
  const [back, setBack] = useState(false); // to the button that opened the form
  const others = [...savedTrips.values()];
  async function save(n: string): Promise<string> {
    const other = named(others, n);
    if (other) return nameTaken(other.name);
    const why = await actions.save(n);
    if (why) return why;
    say(TRIP_SAVED);
    setNaming(false);
    return '';
  }
  if (own)
    return (
      <OwnTrip trip={own} isOpen onNaming={setNaming} {...{done, others, naming, say, actions}} />
    );
  if (naming)
    return (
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
    );
  const custom = trip.id === CUSTOM;
  return (
    <>
      {custom && <p id="unsaved">{NOT_SAVED_YET}</p>}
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
            Change the route
          </button>
        )}
      </div>
    </>
  );
}
