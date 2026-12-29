// Everything more than one screen needs to know, in one place, and the only actions that can change it.
// Nothing in here is ever changed where it is. An action puts a new copy in its place, so a screen can tell what changed by comparing.
// What only one screen needs, such as how far the map is zoomed in, stays with that screen.
import * as phone from './store.js';
import {APPS, clean, isDate, isId, isStamp, known, mergedText, oldPhotos, planMerge, planRestore, random, rec, restoredText} from './logic.js';
import type {Visit} from './listView.ts';
import type {Friend} from './friendsView.ts';
import type {BackupFile} from './actions.ts';

export type Building = {name: string; street: string; city: string; zip: string; built?: string; use?: string; at: [number, number]};
export type County = {fips: string; county: string; seat: string; center: [number, number]; rings: [number, number][][]; main: Building; also?: Building[]};
export type Town = [name: string, lat: number, lng: number];
export type Start = {lat: number; lng: number; label: string; gps: boolean; setAt: string};
export type Near = {on: boolean; miles: number} & Partial<Start>;
export type State = Readonly<{
  counties: readonly County[]; byCode: ReadonlyMap<string, County>; towns: readonly Town[];   // these come with the app
  visits: ReadonlyMap<string, Visit>;     // yours, by county code, or code-2 for a second building
  friends: ReadonlyMap<string, Friend>;
  me: string;                             // a random id that marks this phone's backups, so a friend's app knows whose they are
  goal: 'mine' | 'all'; mapsApp: string; lastBackup: string; near: Near;
  ready: boolean;                         // the visits have loaded
  trouble: string;                        // why the last save didn't work
  open: string;                           // the county whose card is open, or ''
  update: boolean;                        // a new version of the app is ready
}>;
type Photo = {id: string; type: string; data: ArrayBuffer};

export function makeShared(store: typeof phone) {
  let now: State = {
    counties: [], byCode: new Map(), towns: [], visits: new Map(), friends: new Map(), me: '', goal: 'mine', mapsApp: /iPhone|iPad|iPod|Macintosh/.test(globalThis.navigator?.userAgent ?? '') ? 'apple' : 'google', lastBackup: '',
    near: {on: false, miles: 50}, ready: false, trouble: '', open: '', update: false,
  };
  const watching = new Set<() => void>();
  function set(part: Partial<State>) {
    if ((Object.keys(part) as (keyof State)[]).every(k => Object.is(part[k], now[k]))) return;
    now = {...now, ...part}; for (const tell of [...watching]) tell();
  }
  const swap = <T,>(all: ReadonlyMap<string, T>, id: string, x: T | null | undefined) => { const next = new Map(all); if (x) next.set(id, x); else next.delete(id); return next; };
  let slow: ReturnType<typeof setTimeout> | undefined;

  return {
    get: () => now,
    watch: (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell); }; },   // tell runs after every change. Returns how to stop

    setPlaces(counties: County[], towns: Town[]) { set({counties, towns, byCode: new Map(counties.map(c => [c.fips, c]))}); },
    async load() {   // what the phone has kept, with anything odd left out
      try {
        const {visits, friends, settings: s} = await store.loadAll(), mine = new Map<string, Visit>();
        for (const v of visits) if (known(v.id, now.byCode) && isDate(v.visitedOn)) mine.set(v.id, rec(v.visitedOn, v.notes, v.photoIds, v.updatedAt));
        const me = isId(s.me) ? s.me : 'u-' + random(8); if (me !== s.me) store.setSetting('me', me);
        set({visits: mine, friends: new Map(friends.map((p: Friend) => [p.id, p])), me, goal: s.goal === 'all' ? 'all' : 'mine', mapsApp: Object.hasOwn(APPS, s.mapsApp) ? s.mapsApp : now.mapsApp, lastBackup: isStamp(s.lastBackup) ? s.lastBackup : '', near: clean(s.near) || now.near, ready: true});
      } catch { set({trouble: "This phone won't let the app save visits. Close it, open it again, and check that storage isn't full."}); }
    },

    /* ---------- your visits ---------- */
    // Shown at once, and taken back if the phone can't write it. visit: null removes it. add and drop are photos, and photo ids. Answers whether it was saved.
    async saveVisit(id: string, visit: Visit | null, {add = [], drop = []}: {add?: Photo[]; drop?: string[]} = {}) {
      const old = now.visits.get(id), v = visit && {...visit, at: new Date().toISOString()};
      const job = store.saveVisit(id, v, {add, drop});   // before anyone is told, so a screen that asks for a new photo gets it
      set({visits: swap(now.visits, id, v), trouble: ''});
      try { await job; return true; } catch (e) {
        const current = now.visits.get(id) === (v ?? undefined);   // or else it has changed again since, and that change stays
        set({visits: current ? swap(now.visits, id, old) : now.visits, trouble: store.why(e)}); return false;
      }
    },
    async restore(b: BackupFile): Promise<string> {
      try {
        await store.settled(); const was = now.visits, plan = planRestore(b, now.byCode, was); await store.applyRestore(plan);
        const visits = new Map(now.visits); for (const [id, v] of plan.take as [string, Visit][]) if (visits.get(id) === was.get(id)) visits.set(id, v);   // one marked in the meantime was written after this, so it stays
        const me = b.owner && b.owner !== now.me && !now.lastBackup ? b.owner : now.me; if (me !== now.me) store.setSetting('me', me);   // a new phone carries on as the same person
        set({visits, me, trouble: ''}); return restoredText(plan);
      } catch (e) { return store.why(e, 'The phone is out of storage, so nothing was restored.', "That file couldn't be restored. Nothing was changed."); }
    },
    backedUp(at: string) { set({lastBackup: at}); store.setSetting('lastBackup', at); },

    /* ---------- friends ---------- */
    async merge(b: BackupFile, old: Friend | undefined, name: string): Promise<string> {   // old: the friend whose list this replaces
      const id = old ? old.id : 'f-' + random(4), {visits, photos, missing} = planMerge(b, now.byCode, id);
      if (!Object.keys(visits).length) return 'There are no visits in that file, so nothing was merged.';
      const p: Friend = {id, name: old ? old.name : name, owner: b.owner || (old ? old.owner : ''), mergedAt: new Date().toISOString(), visits};
      try { await store.saveFriend(p, {add: photos, drop: oldPhotos(old, photos)}); } catch (e) { return store.why(e, 'The phone is out of storage, so nothing was merged.'); }
      set({friends: swap(now.friends, id, p)}); return mergedText(p.name, old, visits, missing);
    },
    async rename(friend: Friend, name: string): Promise<string> {
      const p = {...friend, name}; try { await store.saveFriend(p); } catch (e) { return store.why(e); }
      set({friends: swap(now.friends, p.id, p)}); return '';
    },
    async remove(friend: Friend): Promise<string> {
      try { await store.removeFriend(friend); } catch (e) { return store.why(e); }
      set({friends: swap(now.friends, friend.id, null)}); return `Removed ${friend.name}'s visits. Yours are unchanged.`;
    },

    /* ---------- choices ---------- */
    setGoal(goal: State['goal']) { set({goal}); store.setSetting('goal', goal); },
    useMapsApp(mapsApp: string) { set({mapsApp}); store.setSetting('mapsApp', mapsApp); },
    moveNear(part: Partial<Near>) {   // written once the slider stops
      set({near: clean({...now.near, ...part}) as Near}); clearTimeout(slow); slow = setTimeout(() => store.setSetting('near', now.near), 400);
    },
    openCounty(open: string) { set({open}); },
    updateReady() { set({update: true}); },
  };
}
export const shared = makeShared(phone);
