// The only file that saves. Everything stays on this phone, in one IndexedDB database.
//   visits:   {id: which place, visitedOn, notes, photoIds, updatedAt}
//   photos:   {id, type, data: the JPEG's bytes}
//   friends: {id, name, color, owner: the id in their backup files, mergedAt, visits: {place:
//   {visitedOn, notes, photoIds}}}
//             a copy of what a friend's last file said; their photos are in
//             photos, with the friend's id in front
//   settings: {id: its name, value}. The list of them is in savedSettings.ts
//             and {id, value} for each saved trip and for the miles of each day, so writing one
//             never touches another
// Each action settles only once the phone has written everything, or nothing.
import type {RestorePlan} from '../backup/restore.ts';
import {visitRow} from '../places/visits.ts';
import {driveId, isDriveId, isTripId, type PlaceId, type TripId} from '../shared/ids.ts';
import type {
  DayMiles,
  Friend,
  Photo,
  SavedSettings,
  SavedTrip,
  Unchecked,
  Visit,
} from '../shared/types.ts';
// photos to write with a save, and ids of photos to delete
export type Pictures = {add?: Photo[]; drop?: string[]};
const NAME = 'courthouses';
// the name can't change: saved visits are under it
const STORES = ['visits', 'photos', 'settings', 'friends'];

let opening: Promise<IDBDatabase> | null = null;
const open = () =>
  (opening ||= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(NAME, 2);
    r.onupgradeneeded = () => {
      for (const n of STORES)
        if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, {keyPath: 'id'});
    };
    r.onsuccess = () => {
      const d = r.result;
      d.onclose = () => {
        opening = null;
      };
      d.onversionchange = () => {
        d.close();
        opening = null;
      };
      ok(d);
    };
    r.onerror = () => {
      opening = null;
      no(r.error);
    };
  }));
type Work<T> = (...stores: IDBObjectStore[]) => {readonly result: T} | void;
async function disk<T>(
  names: string[],
  mode: IDBTransactionMode,
  fn: Work<T>,
  again = true,
): Promise<T | undefined> {
  // runs fn with the stores named
  try {
    const d = await open();
    return await new Promise<T | undefined>((ok, no) => {
      const t = d.transaction(names, mode);
      const q = fn(...names.map(n => t.objectStore(n)));
      t.oncomplete = () => ok(q ? q.result : undefined);
      t.onabort = () => no(t.error || new Error('The save was stopped'));
    });
  } catch (e) {
    if (!again || isFull(e)) throw e;
    opening = null;
    // iOS can drop the database while the app is in the background
    return disk(names, mode, fn, false);
  }
}
const write = (names: string[], fn: Work<unknown>): Promise<unknown> =>
  disk(names, 'readwrite', fn);

// the phone is out of storage. What people are told about it is in troubleView.ts
export const isFull = (e: unknown) => (e as Error | null)?.name === 'QuotaExceededError';

/* ---------- reading ---------- */
const all = async <T>(name: string) => (await disk<T[]>([name], 'readonly', s => s.getAll())) ?? [];
// everything as it was written down, by whichever version of the app did. state.ts has it checked
export async function loadAll() {
  const [visits, rows, friends] = await Promise.all([
    all<Unchecked<Visit & {id: PlaceId}>>('visits'),
    all<{id: string; value: unknown}>('settings'),
    all<unknown>('friends'),
  ]);
  const settings = rows.filter(s => !isTripId(s.id) && !isDriveId(s.id));
  return {
    visits,
    friends,
    settings: Object.fromEntries(settings.map(s => [s.id, s.value])) as Record<string, unknown>,
    savedTrips: rows.filter(s => isTripId(s.id)).map(s => s.value),
    drives: rows.filter(s => isDriveId(s.id)).map(s => s.value),
  };
}
// after anything still being saved, so a photo just added is found. undefined if it isn't there
export const photo = (id: string) =>
  queue.then(() => disk<Photo | undefined>(['photos'], 'readonly', s => s.get(id)));

/* ---------- saving ---------- */
// visits are written one at a time, in the order they were made
let queue: Promise<unknown> = Promise.resolve();
export const settled = () => queue;
export function saveVisit(
  id: PlaceId,
  visit: Visit | null,
  {add = [], drop = []}: Pictures = {},
): Promise<unknown> {
  // null removes it
  const job = queue.then(() =>
    write(['visits', 'photos'], (vs, ps) => {
      if (visit) vs.put(visitRow(id, visit));
      else vs.delete(id);
      for (const p of drop) ps.delete(p);
      for (const p of add) ps.put(p);
    }),
  );
  queue = job.catch(() => {});
  return job;
}
const tripRow = (trip: SavedTrip) => ({id: trip.id, value: trip});
const driveRow = (drive: DayMiles) => ({id: driveId(drive.day), value: drive});
// with the moments the visits were restored, so the phone never has one without the other
export const applyRestore = (
  {
    take,
    photos,
    drop,
    trips,
    drives,
  }: Pick<RestorePlan, 'take' | 'photos' | 'drop' | 'trips' | 'drives'>,
  restored: SavedSettings['restored'],
) =>
  write(['visits', 'photos', 'settings'], (vs, ps, ss) => {
    for (const [id, v] of take) vs.put(visitRow(id, v));
    for (const p of photos) ps.put(p);
    for (const id of drop) ps.delete(id);
    for (const trip of trips) ss.put(tripRow(trip));
    for (const drive of drives) ss.put(driveRow(drive));
    if (take.length || photos.length || drives.length)
      ss.put({id: 'restored' satisfies keyof SavedSettings, value: restored});
  });
export const saveFriend = (friend: Friend, {add = [], drop = []}: Pictures = {}) =>
  write(['friends', 'photos'], (fs, ps) => {
    fs.put(friend);
    for (const p of add) ps.put(p);
    for (const id of drop) ps.delete(id);
  });
export const removeFriend = (friend: Friend) =>
  write(['friends', 'photos'], (fs, ps) => {
    fs.delete(friend.id);
    for (const v of Object.values(friend.visits)) for (const id of v.photoIds) ps.delete(id);
  });
export const saveTrip = (trip: SavedTrip) => write(['settings'], s => s.put(tripRow(trip)));
export const removeTrip = (id: TripId) => write(['settings'], s => s.delete(id));
export const saveDrive = (drive: DayMiles) => write(['settings'], s => s.put(driveRow(drive)));
export const removeDrive = (day: string) => write(['settings'], s => s.delete(driveId(day)));
// losing a setting isn't worth a message
export const setSetting = <K extends keyof SavedSettings>(id: K, value: SavedSettings[K]) =>
  write(['settings'], s => s.put({id, value})).catch(() => {});
// left over from the first test page
export const clearPhoneCheck = () => {
  try {
    indexedDB.deleteDatabase('phone-check');
  } catch {}
};
