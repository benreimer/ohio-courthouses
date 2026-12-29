// The only file that saves. Everything stays on this phone, in one IndexedDB database.
//   visits:   {id: county FIPS code (or code-2 for a second building), visitedOn, notes, photoIds, updatedAt}
//   photos:   {id, type, data: the JPEG's bytes}
//   friends:  {id, name, owner: the id in their backup files, mergedAt, visits: {code: {visitedOn, notes, photoIds}}}
//             a copy of what a friend's last file said; their photos are in photos, with the friend's id in front
//   settings: {id: 'near' | 'mapsApp' | 'lastBackup' | 'goal' | 'me', value}
// Each action settles only once the phone has written everything, or nothing.
import {row} from './logic.js';
const NAME = 'courthouses', STORES = ['visits', 'photos', 'settings', 'friends'];   // the name can't change: saved visits are under it

let opening = null;
const open = () => opening ||= new Promise((ok, no) => {
  const r = indexedDB.open(NAME, 2);
  r.onupgradeneeded = () => { for (const n of STORES) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, {keyPath: 'id'}); };
  r.onsuccess = () => { const d = r.result; d.onclose = () => { opening = null; }; d.onversionchange = () => { d.close(); opening = null; }; ok(d); };
  r.onerror = () => { opening = null; no(r.error); };
});
async function disk(names, mode, fn, again = true) {   // runs fn with the stores named
  try {
    const d = await open();
    return await new Promise((ok, no) => {
      const t = d.transaction(names, mode), q = fn(...names.map(n => t.objectStore(n)));
      t.oncomplete = () => ok(q && q.result); t.onabort = () => no(t.error || new Error('The save was stopped'));
    });
  } catch (e) {
    if (!again || isFull(e)) throw e;
    opening = null; return disk(names, mode, fn, false);   // iOS can drop the database while the app is in the background
  }
}
const write = (names, fn) => disk(names, 'readwrite', fn);

/* ---------- when it goes wrong ---------- */
export const isFull = e => !!e && e.name === 'QuotaExceededError';
export const why = (e, full = "That didn't save: the phone is out of storage.", other = "That didn't save. Close the app, open it again and retry.") => isFull(e) ? full : other;

/* ---------- reading ---------- */
const all = name => disk([name], 'readonly', s => s.getAll());
export async function loadAll() {
  const [visits, settings, friends] = await Promise.all(['visits', 'settings', 'friends'].map(all));
  return {visits, friends, settings: Object.fromEntries(settings.map(s => [s.id, s.value]))};
}
export const photo = id => queue.then(() => disk(['photos'], 'readonly', s => s.get(id)));   // after anything still being saved, so a photo just added is found. undefined if it isn't there

/* ---------- saving ---------- */
/** @typedef {{add?: {id: string, type: string, data: ArrayBuffer}[], drop?: string[]}} Pictures   photos to write with a save, and ids of photos to delete */
let queue = Promise.resolve();   // visits are written one at a time, in the order they were made
export const settled = () => queue;
/** @param {string} id @param {any} visit null removes it @param {Pictures} pictures */
export function saveVisit(id, visit, {add = [], drop = []} = {}) {
  const job = queue.then(() => write(['visits', 'photos'], (vs, ps) => {
    if (visit) vs.put(row(id, visit)); else vs.delete(id);
    for (const p of drop) ps.delete(p);
    for (const p of add) ps.put(p);
  }));
  queue = job.catch(() => {}); return job;
}
export const applyRestore = ({take, photos, drop}) => write(['visits', 'photos'], (vs, ps) => {
  for (const [id, v] of take) vs.put(row(id, v)); for (const p of photos) ps.put(p); for (const id of drop) ps.delete(id);
});
/** @param {any} friend @param {Pictures} pictures */
export const saveFriend = (friend, {add = [], drop = []} = {}) => write(['friends', 'photos'], (fs, ps) => {
  fs.put(friend); for (const p of add) ps.put(p); for (const id of drop) ps.delete(id);
});
export const removeFriend = friend => write(['friends', 'photos'], (fs, ps) => {
  fs.delete(friend.id); for (const v of Object.values(friend.visits)) for (const id of v.photoIds) ps.delete(id);
});
export const setSetting = (id, value) => write(['settings'], s => s.put({id, value})).catch(() => {});   // losing a setting isn't worth a message
export const clearPhoneCheck = () => { try { indexedDB.deleteDatabase('phone-check'); } catch {} };   // left over from the first test page
