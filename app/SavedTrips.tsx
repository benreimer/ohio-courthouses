// Saved trips: the list of them, and the buttons under an open trip that save, rename or remove it.
import {useState} from 'react';
import {Ask} from './Ask.tsx';
import {NameForm} from './NameForm.tsx';
import {askRemoveTrip} from './askView.ts';
import {named} from './names.ts';
import {
  nameTaken,
  newestFirst,
  IN_BACKUPS,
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

export type YourTripsProps = {
  savedTrips: State['savedTrips'];
  places: readonly Place[];
  ready: boolean;
  onOpen: (id: string) => void;
};
export const YourTrips = ({savedTrips, places, ready, onOpen}: YourTripsProps) => (
  <section aria-labelledby="yours">
    <h3 id="yours">Your trips</h3>
    <ul id="mytrips" className="trips">
      {newestFirst(savedTrips).map(t => {
        const stops = stopsOn(t, places);
        return (
          <li key={t.id}>
            <button onClick={() => onOpen(t.id)}>
              <b>{t.name}</b>
              {ready && (
                <>
                  <span>{progress(stops, t)}</span>
                  <span>{upNext(stops)}</span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ul>
    <p id="tripsmall" className="small">
      {IN_BACKUPS}
    </p>
  </section>
);

export type KeepTripProps = {
  trip: Trip; // the one that is open
  own: SavedTrip | undefined; // the same one, if it is saved
  done: string; // how far it got
  savedTrips: State['savedTrips'];
  ready: boolean;
  say: (text: string) => void;
  actions: Pick<TripActions, 'save' | 'rename' | 'remove'>;
};
export function KeepTrip({trip, own, done, savedTrips, ready, say, actions}: KeepTripProps) {
  const [asking, ask] = useState<'name' | 'remove' | null>(null);
  const [back, setBack] = useState(false);
  // back: the button that opened the form gets the focus again
  const others = [...savedTrips.values()];
  async function name(n: string): Promise<string> {
    // '' when it has been saved, or else why it hasn't
    const other = named(others, n);
    if (other && other.id !== own?.id) return nameTaken(other.name);
    const why = await (own ? actions.rename(own.id, n) : actions.save(n));
    if (why) return why;
    if (!own) say(TRIP_SAVED);
    setBack(!!own);
    ask(null);
    return '';
  }
  async function remove({id, name}: SavedTrip) {
    ask(null);
    const why = await actions.remove(id);
    say(why || removedTrip(name));
  }
  if (asking === 'name')
    return (
      <NameForm
        id="own"
        ask={own ? 'New name' : 'Name this trip'}
        hint={own ? '' : IN_BACKUPS}
        go="Save"
        placeholder="Trip name"
        first={own ? own.name : suggestName(trip, others)}
        replace={!own}
        onName={name}
        onCancel={() => {
          setBack(true);
          ask(null);
        }}
      />
    );
  if (!own)
    return (
      <button
        id="keep"
        autoFocus={back}
        disabled={!ready}
        onClick={() => {
          say('');
          ask('name');
        }}
      >
        Save this trip
      </button>
    );
  return (
    <div id="owned">
      <button
        id="retitle"
        autoFocus={back}
        onClick={() => {
          say('');
          ask('name');
        }}
      >
        Rename
      </button>
      <button id="untrip" onClick={() => ask('remove')}>
        Remove
      </button>
      {asking === 'remove' && (
        <Ask
          question={askRemoveTrip(own.name, done)}
          onYes={() => remove(own)}
          onNo={() => ask(null)}
        />
      )}
    </div>
  );
}
