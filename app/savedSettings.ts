// Everything the phone remembers apart from visits, photos and friends. One line for each setting:
// what it is until someone chooses, and how to check what was saved.
// Phones already hold these, so the names and what is saved under them can't change. To add one,
// name it in SavedSettings in types.ts, and TypeScript asks for its line here.
import {isStamp} from './dates.ts';
import {isMapsApp} from './directions.ts';
import {cleanNear} from './distance.ts';
import {isFriendId, isOwnerId, type FriendId} from './ids.ts';
import {cleanTrip} from './trips.ts';
import type {SavedSettings, Trip} from './types.ts';

// read: null when it makes no sense
type Setting<T> = {first: () => T; read: (saved: unknown, trips: readonly Trip[]) => T | null};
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
  near: {first: () => ({on: false, miles: 50}), read: cleanNear},
  trip: {first: () => null, read: cleanTrip},
  goal: {first: () => 'mine', read: only(x => x === 'all' || x === 'mine')},
  // whoever it is may be gone by now, and then everyone is shown
  showFriend: {
    first: () => '',
    read: only((x): x is FriendId | 'mine' | '' => x === '' || x === 'mine' || isFriendId(x)),
  },
  mapsApp: {first: () => (isApple() ? 'apple' : 'google'), read: only(isMapsApp)},
  lastBackup: {first: () => '', read: only(isStamp)},
  me: {first: () => '', read: only(isOwnerId)},
  restored: {first: () => ({}), read: moments},
};
const NAMES = Object.keys(SETTINGS) as (keyof SavedSettings)[];

export const firstSettings = () =>
  Object.fromEntries(NAMES.map(name => [name, SETTINGS[name].first()])) as SavedSettings;
export function readSettings(
  saved: Readonly<Record<string, unknown>>,
  trips: readonly Trip[],
): Partial<SavedSettings> {
  // what the phone has kept, without anything that is missing or odd
  return Object.fromEntries(
    NAMES.flatMap(name => {
      const value = Object.hasOwn(saved, name) ? SETTINGS[name].read(saved[name], trips) : null;
      return value === null ? [] : [[name, value]];
    }),
  );
}
