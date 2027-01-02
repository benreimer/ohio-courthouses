// Miles driven: a day, its miles, and the days that have some. They are typed in, because the app
// can't follow the phone.
import {useRef, useState, type FormEvent} from 'react';
import {Ask} from '../ui/Ask.tsx';
import {askRemoveMiles} from '../ui/askView.ts';
import {okDate} from '../shared/dates.ts';
import {readMiles} from '../trips/drives.ts';
import {
  BAD_DAY,
  BAD_MILES,
  daysInOrder,
  milesOn,
  removedLine,
  savedLine,
  visitedOn,
  WHERE_FROM,
} from '../trips/drivesView.ts';
import {useToday} from '../ui/useToday.ts';
import type {MilesActions} from '../trips/tripActions.ts';
import type {Place} from '../places/places.ts';
import {notSaved} from '../ui/troubleView.ts';
import type {Saved, State} from '../shared/types.ts';

const FEW = 5; // days to show at first
// day: null is today. typed: null is what that day has already
type Form = {day: string | null; typed: string | null; said: string};
export type MilesProps = {
  drives: State['drives'];
  places: readonly Place[]; // of every list
  actions: MilesActions;
};
export function Miles({drives, places, actions}: MilesProps) {
  const now = useToday();
  const [form, set] = useState<Form>({day: null, typed: null, said: ''});
  const day = form.day ?? now;
  const has = drives.get(day)?.miles;
  const shown = form.typed ?? String(has ?? '');
  const [asking, ask] = useState(false);
  const [all, showAll] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const days = daysInOrder(drives);
  const turnTo = (other: string) => set({day: other, typed: null, said: ''});
  const say = (said: string) => set(f => ({...f, said}));
  // By the time the phone has it, the form may be on another day, with something typed
  const done = (saved: Saved, line: string) =>
    set(f => {
      if (!saved.ok) return {...f, said: notSaved(saved.why)};
      return (f.day ?? now) === day ? {day, typed: null, said: line} : f;
    });
  async function save(e: FormEvent) {
    e.preventDefault();
    const miles = readMiles(shown);
    if (!okDate(day)) return say(BAD_DAY);
    if (miles === null) {
      say(BAD_MILES);
      return box.current?.focus();
    }
    done(await actions.saveDrive(day, miles), savedLine({day, miles}));
  }
  async function remove() {
    ask(false);
    done(await actions.saveDrive(day, null), removedLine(day));
  }
  return (
    <section id="driven">
      <h3>Miles driven</h3>
      <p>{WHERE_FROM}</p>
      <form onSubmit={save} noValidate>
        <label htmlFor="driveday">
          Day
          <input
            id="driveday"
            type="date"
            max={now}
            value={day}
            onChange={e => turnTo(e.target.value)}
          />
        </label>
        <label htmlFor="drivemiles">
          Miles
          <input
            id="drivemiles"
            ref={box}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={8}
            value={shown}
            onChange={e => set({day, typed: e.target.value, said: ''})}
          />
        </label>
        <button id="drivesave">Save</button>
        {has !== undefined && (
          <button id="driveoff" type="button" onClick={() => ask(true)}>
            Remove
          </button>
        )}
      </form>
      <p id="drivesaid" role="status">
        {form.said || visitedOn(day, places)}
      </p>
      {days.length > 0 && (
        <ul id="drivedays">
          {days.slice(0, all ? undefined : FEW).map(d => (
            <li key={d.day}>
              <button
                aria-label={`${d.date}, ${d.miles}, change`}
                onClick={() => {
                  turnTo(d.day);
                  box.current?.focus();
                }}
              >
                <span>{d.date}</span>
                <b>{d.miles}</b>
              </button>
            </li>
          ))}
        </ul>
      )}
      {days.length > FEW && !all && (
        <button id="drivesall" onClick={() => showAll(true)}>
          Show all {days.length} days
        </button>
      )}
      {asking && (
        <Ask
          question={askRemoveMiles(milesOn({day, miles: has ?? 0}))}
          onYes={remove}
          onNo={() => ask(false)}
        />
      )}
    </section>
  );
}
