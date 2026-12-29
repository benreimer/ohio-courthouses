// Everything more than one screen needs to know, in one place, and the only actions that can change it.
// Nothing in here is ever changed where it is. An action puts a new copy in its place, so a screen can tell what changed by comparing.
// What only one screen needs, such as how far the map is zoomed in, stays with that screen.
import * as phone from './store.ts';
import {clean, isDate, isId, isMapsApp, isStamp, mergedText, newId, oldPhotos, planMerge, planRestore, random, rec, restoredText, type BackupFile, type MapsApp} from './logic.ts';
import {known, type CountyCode, type PlaceId} from './ids.ts';
import {cleanTrip} from './tripView.ts';
import type {County, Friend, Near, OpenTrip, Town, Trip, Visit} from './types.ts';

export type Open = {id: CountyCode; from: 'list' | 'map'; n: number};   // n is new every time, so opening the same county again starts its card over
export type State = Readonly<{
  counties: readonly County[]; byCode: ReadonlyMap<CountyCode, County>; towns: readonly Town[]; trips: readonly Trip[];   // these come with the app
  visits: ReadonlyMap<PlaceId, Visit>;    // yours
  friends: ReadonlyMap<string, Friend>;
  me: string;                             // a random id that marks this phone's backups, so a friend's app knows whose they are
  goal: 'mine' | 'all'; mapsApp: MapsApp; lastBackup: string; near: Near;
  ready: boolean;                         // the visits have loaded
  trouble: string;                        // why the last save didn't work
  open: Open | null;                      // the county whose card is open
  adding: ReadonlyMap<PlaceId, number>;   // photos on their way in
  planning: boolean;                      // the trips are listed, and none is chosen yet
  trip: OpenTrip | null;                  // the trip that is open. Near me and trips are never on together
  picking: boolean;                       // waiting for a tap on the map, which will be the starting point
  fit: number;                            // goes up each time the map should bring near me or the trip into view
  update: boolean;                        // a new version of the app is ready
}>;
const NONE: State['adding'] = new Map();

export function makeShared(store: typeof phone) {
  let now: State = {
    counties: [], byCode: new Map(), towns: [], trips: [], visits: new Map(), friends: new Map(), me: '', goal: 'mine', mapsApp: /iPhone|iPad|iPod|Macintosh/.test(globalThis.navigator?.userAgent ?? '') ? 'apple' : 'google', lastBackup: '',
    near: {on: false, miles: 50}, ready: false, trouble: '', open: null, adding: NONE, planning: false, trip: null, picking: false, fit: 0, update: false,
  };
  const watching = new Set<() => void>();
  function set(part: Partial<State>) {
    if ((Object.keys(part) as (keyof State)[]).every(k => Object.is(part[k], now[k]))) return;
    now = {...now, ...part}; for (const tell of [...watching]) tell();
  }
  const swap = <K, T>(all: ReadonlyMap<K, T>, id: K, x: T | null | undefined) => { const next = new Map(all); if (x) next.set(id, x); else next.delete(id); return next; };
  let slow: ReturnType<typeof setTimeout> | undefined, opened = 0;
  let kept: State['visits'] = now.visits;   // your visits as the phone has them. now.visits runs ahead of this while a save is being written

  // Shown at once, and taken back if the phone can't write it. also: what else changes at the same moment
  async function save(id: PlaceId, visit: Visit | null, {add = [], drop = []}: phone.Pictures = {}, also: Partial<State> = {}) {
    const v = visit && {...visit, at: new Date().toISOString()}, job = store.saveVisit(id, v, {add, drop});   // before anyone is told, so a screen that asks for a new photo gets it
    set({visits: swap(now.visits, id, v), trouble: '', ...also});
    try { await job; kept = swap(kept, id, v); return true; } catch (e) {
      const current = now.visits.get(id) === (v ?? undefined);   // or else it has changed again since, and that change stays
      set({visits: current ? swap(now.visits, id, kept.get(id)) : now.visits, trouble: store.why(e)}); return false;
    }
  }

  const leaveTrip = () => { if (now.trip) store.setSetting('trip', null); };
  function clear(): Partial<State> {   // makes room for trips: near me goes off, the card closes, and the map goes to what comes next
    const near = now.near.on ? {...now.near, on: false} : now.near; if (near !== now.near) { clearTimeout(slow); store.setSetting('near', near); }
    return {near, open: null, picking: false, fit: now.fit + 1};
  }

  return {
    get: () => now,
    watch: (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell); }; },   // tell runs after every change. Returns how to stop

    setPlaces(counties: County[], towns: Town[], trips: readonly Trip[] = now.trips) { set({counties, towns, trips, byCode: new Map(counties.map(c => [c.fips, c]))}); },
    noPlaces() { set({trouble: "The map didn't load. Check your signal and open the app again."}); },
    async load() {   // what the phone has kept, with anything odd left out
      try {
        const {visits, friends, settings: s} = await store.loadAll(), mine = new Map<PlaceId, Visit>();
        for (const v of visits) if (known(v.id, now.byCode) && isDate(v.visitedOn)) mine.set(v.id, rec(v.visitedOn, v.notes, v.photoIds, v.updatedAt));
        const me = isId(s.me) ? s.me : 'u-' + random(8); if (me !== s.me) store.setSetting('me', me);
        const trip = cleanTrip(s.trip, now.trips), was = clean(s.near) || now.near, near = trip && was.on ? {...was, on: false} : was; kept = mine; set({near, trip, fit: now.fit + (near.on || trip ? 1 : 0), visits: mine, friends: new Map(friends.map(p => [p.id, p])), me, goal: s.goal === 'all' ? 'all' : 'mine', mapsApp: isMapsApp(s.mapsApp) ? s.mapsApp : now.mapsApp, lastBackup: isStamp(s.lastBackup) ? s.lastBackup : '', ready: true});
      } catch { set({trouble: "This phone won't let the app save visits. Close it, open it again, and check that storage isn't full."}); }
    },

    /* ---------- your visits ---------- */
    // visit: null removes it. add and drop are photos, and photo ids. Answers whether it was saved.
    saveVisit: (id: PlaceId, visit: Visit | null, pictures: phone.Pictures = {}) => save(id, visit, pictures),
    async addPhotos(id: PlaceId, files: readonly File[], shrink: (file: File) => Promise<ArrayBuffer>): Promise<number> {   // one at a time, each onto the visit as it is by then. Answers how many couldn't be read
      const coming = (more: number) => { const adding = swap(now.adding, id, (now.adding.get(id) ?? 0) + more); return {adding: adding.size ? adding : NONE}; }; let bad = 0; set(coming(files.length));
      for (const file of files) {
        let data: ArrayBuffer | null = null; try { data = await shrink(file); } catch { bad++; }
        const v = now.visits.get(id), photo = newId();   // no visit: it was removed in the meantime
        if (data && v) await save(id, {...v, p: [...v.p, photo]}, {add: [{id: photo, type: 'image/jpeg', data}]}, coming(-1)); else set(coming(-1));
      }
      return bad;
    },
    async restore(b: BackupFile): Promise<string> {
      try {
        await store.settled(); const was = now.visits, had = kept, plan = planRestore(b, now.byCode, was); await store.applyRestore(plan);
        const bring = (into: State['visits'], before: State['visits']) => { const all = new Map(into); for (const [id, v] of plan.take) if (all.get(id) === before.get(id)) all.set(id, v); return all; };   // one marked in the meantime was written after this, so it stays
        const visits = bring(now.visits, was); kept = bring(kept, had);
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
    useMapsApp(mapsApp: string) { if (!isMapsApp(mapsApp)) return; set({mapsApp}); store.setSetting('mapsApp', mapsApp); },
    moveNear(part: Partial<Near>, refit = true) {   // written once the slider stops
      if (part.on && now.trip) store.setSetting('trip', null);
      set({...(part.on ? {planning: false, trip: null} : {}), near: clean({...now.near, ...part}) ?? now.near, fit: now.fit + (refit ? 1 : 0), picking: now.picking && part.lat === undefined && part.on !== false}); clearTimeout(slow); slow = setTimeout(() => store.setSetting('near', now.near), 400);
    },
    aim(picking: boolean) { if (picking !== now.picking) set({picking, fit: now.fit + 1, open: picking ? null : now.open}); },   // the card makes way for the map
    planTrip() { leaveTrip(); set({...clear(), planning: true, trip: null}); },
    openTrip(id: string) { const trip = cleanTrip({id}, now.trips); if (trip) { set({...clear(), planning: false, trip}); store.setSetting('trip', trip); } },
    startTripAt(from: string) { const trip = now.trip && cleanTrip({...now.trip, from}, now.trips); if (trip) { set({trip}); store.setSetting('trip', trip); } },
    closeTrip() { leaveTrip(); set({planning: false, trip: null, fit: now.fit + 1}); },
    openCounty(id: CountyCode, from: Open['from']) { set({open: {id, from, n: ++opened}}); },
    closeCounty() { set({open: null}); },
    updateReady() { set({update: true}); },
  };
}
export const shared = makeShared(phone);
