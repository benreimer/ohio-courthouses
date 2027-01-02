// Everything the phone remembers apart from visits, photos and friends. One line for each setting:
// what it is until someone chooses, and how to check what was saved.
// Phones already hold these, so the names and what is saved under them can't change. To add one,
// name it in SavedSettings in types.ts, and TypeScript asks for its line here.
import {isStamp} from '../shared/dates.ts';
import {isMapsApp} from '../places/directions.ts';
import {cleanNear} from '../places/distance.ts';
import {isFriendId, isOwnerId, type FriendId} from '../shared/ids.ts';
import {isList, LISTS, readOff} from '../places/lists.ts';
import {CUSTOM} from '../routing/route.ts';
import {cleanForm, EMPTY_FORM} from '../trips/routeForm.ts';
import {cleanTrip, readTrip} from '../trips/trips.ts';
import type {Sites, SavedSettings, Trip} from '../shared/types.ts';

// what a saved setting may name, so it can be checked
export type Known = {trips: readonly Trip[]; by: Sites};
// read: null when it makes no sense
type Setting<T> = {first: () => T; read: (saved: unknown, known: Known) => T | null};
const customOnly = (trip: Trip | null) => (trip?.way && trip.id === CUSTOM ? trip : null);
const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(globalThis.navigator?.userAgent ?? '');
const only =
  <T>(ok: (x: unknown) => x is T) =>
  (x: unknown) =>
    ok(x) ? x : null;
// each moment by itself, so an odd one doesn't take the others with it
const moments = (x: unknown): SavedSettings['restored'] | null =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).filter(([, at]) => isStamp(at)))
    : null;
const SETTINGS: {[K in keyof SavedSettings]: Setting<SavedSettings[K]>} = {
  list: {first: () => LISTS[0]!, read: only(isList)},
  off: {first: () => [], read: readOff},
  near: {first: () => ({on: false, miles: 50}), read: cleanNear},
  route: {first: () => EMPTY_FORM, read: cleanForm},
  custom: {first: () => null, read: (saved, {by}) => customOnly(readTrip(saved, by))},
  // after custom, because that may be the one that is open
  trip: {first: () => null, read: (saved, {trips}) => cleanTrip(saved, trips)},
  goal: {first: () => 'mine', read: only(x => x === 'all' || x === 'mine')},
  // whoever it is may be gone by now, and then everyone is shown
  showFriend: {
    first: () => '',
    read: only((x): x is FriendId | 'mine' | '' => x === '' || x === 'mine' || isFriendId(x)),
  },
  mapsApp: {first: () => (isApple() ? 'apple' : 'google'), read: only(isMapsApp)},
  lastBackup: {first: () => '', read: only(isStamp)},
  tripsBackup: {first: () => '', read: only(isStamp)},
  me: {first: () => '', read: only(isOwnerId)},
  restored: {first: () => ({}), read: moments},
  checkIn: {first: () => false, read: only(x => x === true || x === false)},
};
const NAMES = Object.keys(SETTINGS) as (keyof SavedSettings)[];

export const firstSettings = () =>
  Object.fromEntries(NAMES.map(name => [name, SETTINGS[name].first()])) as SavedSettings;
export function readSettings(
  saved: Readonly<Record<string, unknown>>,
  {trips, by}: Known,
): Partial<SavedSettings> {
  // what the phone has kept, without anything that is missing or odd
  const found: Partial<SavedSettings> = {};
  for (const name of NAMES) {
    if (!Object.hasOwn(saved, name)) continue;
    const known = {by, trips: found.custom ? [...trips, found.custom] : trips};
    const value = SETTINGS[name].read(saved[name], known);
    if (value !== null) Object.assign(found, {[name]: value});
  }
  return found;
}
