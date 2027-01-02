// What every change to the shared data is made with: the data itself, who is told, whose turn it
// is, what is written down a moment later, and the way from one screen to another. The changes are
// in a file for each subject, changeVisits.ts and so on, and state.ts puts them together.
import type * as phone from './store.ts';
import {nearOf} from '../near/nearView.ts';
import {onTrips} from '../trips/trips.ts';
import type {NotSaved, OneWay, Saved, Showing, State} from '../shared/types.ts';

export const WHOLE_MAP: Showing = {what: 'ohio'};
export const NEAR: Showing = {what: 'near'};
export const START: Showing = {what: 'start'};
// the same things, with one put in, changed or taken out
export const swap = <K, T>(all: ReadonlyMap<K, T>, id: K, x: T | null | undefined) => {
  const next = new Map(all);
  if (x) next.set(id, x);
  else next.delete(id);
  return next;
};

// what a change answers when it couldn't be made
export const not = (why: NotSaved) => ({ok: false, why}) as const;

export function makeCore(store: typeof phone, first: State) {
  let now = first;
  const watching = new Set<() => void>();
  function set(part: Partial<State>) {
    if ((Object.keys(part) as (keyof State)[]).every(k => Object.is(part[k], now[k]))) return;
    now = {...now, ...part};
    for (const tell of [...watching]) tell();
  }
  // written once a slider stops, or at once by whatever can't wait
  const slow: {near?: ReturnType<typeof setTimeout>; route?: ReturnType<typeof setTimeout>} = {};
  let under = WHOLE_MAP; // what the trips were opened from, and what closing them goes back to

  // restores, backups, and changes to friends and saved trips are made one at a time, so each
  // starts from what the one before it left
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>) => {
    const mine = turn.then(job);
    turn = mine.catch(() => {});
    return mine;
  };
  const whyNot = (e: unknown): NotSaved => (store.isFull(e) ? 'full' : 'failed');
  // has the phone write something down, and answers whether it did
  const write = async (job: Promise<unknown>): Promise<Saved> => {
    try {
      await job;
      return {ok: true};
    } catch (e) {
      return not(whyNot(e));
    }
  };
  const KEEP = {
    near: () => store.setSetting('near', nearOf(now)),
    route: () => store.setSetting('route', now.route),
  };
  const keep = (what: keyof typeof KEEP) => {
    clearTimeout(slow[what]);
    KEEP[what]();
  };
  const keepSoon = (what: keyof typeof KEEP) => {
    clearTimeout(slow[what]);
    slow[what] = setTimeout(KEEP[what], 400);
  };
  const keepCustom = (custom: OneWay | null) => store.setSetting('custom', custom);
  function show(showing: Showing, also: Partial<State>) {
    // the only way to change what is showing, so the phone always has
    // the trip that is open, or none
    const was = now.showing;
    set({showing, ...also});
    if (showing === was) return;
    if (showing.what === 'trip') store.setSetting('trip', {id: showing.id, from: showing.from});
    else if (was.what === 'trip') store.setSetting('trip', null);
  }
  function goTo(showing: Showing, also: Partial<State> = {}) {
    // Another screen: the card closes, and the map goes to what comes next.
    // showing is new each time, so an answer for the time before can be told apart
    const was = nearOf(now).on;
    // a list can open on a trip, and the start screen is not behind it
    if (onTrips(showing) && !onTrips(now.showing))
      under = now.showing === START ? WHOLE_MAP : now.showing;
    show(showing, {open: null, picking: '', fit: now.fit + 1, ...also});
    if (nearOf(now).on !== was) keep('near'); // near me has gone off, or is on again
  }

  return {
    store,
    get: () => now,
    set,
    // tell runs after every change. Returns how to stop
    watch: (tell: () => void) => {
      watching.add(tell);
      return () => {
        watching.delete(tell);
      };
    },
    inTurn,
    write,
    whyNot,
    keep,
    keepSoon,
    keepCustom,
    show,
    goTo,
    closeTrips: () => goTo(under),
  };
}
export type Core = ReturnType<typeof makeCore>;
