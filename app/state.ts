// Everything more than one screen needs to know, in one place, and the only actions that can change it.
// Nothing in here is ever changed where it is. An action puts a new copy in its place, so a screen can tell what changed by comparing.
// What only one screen needs, such as how far the map is zoomed in, stays with that screen.
import * as phone from './store.ts';
import {planRestore, restoredText, type BackupFile} from './logic.ts';
import {mergedText, oldPhotos, planMerge} from './friends.ts';
import {isId, newId, random, rec} from './visits.ts';
import {isMapsApp, type MapsApp} from './directions.ts';
import {clean} from './distance.ts';
import {isDate, isStamp} from './dates.ts';
import {known, type CountyCode, type PlaceId} from './ids.ts';
import {nearOf} from './nearView.ts';
import {cleanTrip} from './tripView.ts';
import type {County, Friend, Near, Reach, Showing, Town, Trip, Visit} from './types.ts';

export type Open = {id: CountyCode; from: 'list' | 'map'; n: number};   // n is new every time, so opening the same county again starts its card over
export type State = Readonly<{
  counties: readonly County[]; byCode: ReadonlyMap<CountyCode, County>; towns: readonly Town[]; trips: readonly Trip[];   // these come with the app
  visits: ReadonlyMap<PlaceId, Visit>;    // yours
  friends: ReadonlyMap<string, Friend>;
  me: string;                             // a random id that marks this phone's backups, so a friend's app knows whose they are
  goal: 'mine' | 'all'; mapsApp: MapsApp; lastBackup: string;
  ready: boolean;                         // the visits have loaded
  trouble: string;                        // why the last save didn't work
  open: Open | null;                      // the county whose card is open
  adding: ReadonlyMap<PlaceId, number>;   // photos on their way in
  showing: Showing;                       // all of Ohio, near me, or a trip. One value, so two of them can't be on together
  near: Reach;                            // near me's distance and starting point, also while it is off
  picking: boolean;                       // waiting for a tap on the map, which will be the starting point
  fit: number;                            // goes up each time the map should bring what is showing into view
  update: boolean;                        // a new version of the app is ready
}>;
const GONE = "That friend isn't on this phone any more.";
const NONE: State['adding'] = new Map(), OHIO: Showing = {what: 'ohio'}, NEAR: Showing = {what: 'near'}, TRIPS: Showing = {what: 'trips'};
const reach = (saved: unknown): Reach | null => { const near = clean(saved); if (!near) return null; const {on, ...rest} = near; return rest; };

export function makeShared(store: typeof phone) {
  let now: State = {
    counties: [], byCode: new Map(), towns: [], trips: [], visits: new Map(), friends: new Map(), me: '', goal: 'mine', mapsApp: /iPhone|iPad|iPod|Macintosh/.test(globalThis.navigator?.userAgent ?? '') ? 'apple' : 'google', lastBackup: '',
    showing: OHIO, near: {miles: 50}, ready: false, trouble: '', open: null, adding: NONE, picking: false, fit: 0, update: false,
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

  let turn: Promise<unknown> = Promise.resolve();   // changes to friends are made one at a time, so each starts from what the one before it left
  const inTurn = (job: () => Promise<string>) => { const mine = turn.then(job); turn = mine.catch(() => {}); return mine; };
  const keepNear = () => { clearTimeout(slow); store.setSetting('near', nearOf(now)); };
  function show(showing: Showing, also: Partial<State>) {   // the only way to change what is showing, so the phone always has the trip that is open, or none
    const was = now.showing; set({showing, ...also}); if (showing === was) return;
    if (showing.what === 'trip') store.setSetting('trip', {id: showing.id, from: showing.from}); else if (was.what === 'trip') store.setSetting('trip', null);
  }
  function showTrips(showing: Showing) {   // the card closes, and the map goes to what comes next
    const near = now.showing.what === 'near'; show(showing, {open: null, picking: false, fit: now.fit + 1}); if (near) keepNear();   // near me has gone off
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
        const trip = cleanTrip(s.trip, now.trips), near = clean(s.near), showing: Showing = trip ? {what: 'trip', ...trip} : near?.on ? NEAR : now.showing; kept = mine;   // if both were saved, the app was closed before near me was written as off
        set({showing, near: reach(s.near) ?? now.near, fit: now.fit + (trip || near?.on ? 1 : 0), visits: mine, friends: new Map(friends.map(p => [p.id, p])), me, goal: s.goal === 'all' ? 'all' : 'mine', mapsApp: isMapsApp(s.mapsApp) ? s.mapsApp : now.mapsApp, lastBackup: isStamp(s.lastBackup) ? s.lastBackup : '', ready: true});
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
    // Each takes an id and looks the friend up when its turn comes, because the screen may still show them as they were.
    merge: (b: BackupFile, friend: string | undefined, name: string) => inTurn(async () => {   // friend: whose list this replaces
      const old = friend === undefined ? undefined : now.friends.get(friend), id = old ? old.id : 'f-' + random(4), {visits, photos, missing} = planMerge(b, now.byCode, id);
      if (!Object.keys(visits).length) return 'There are no visits in that file, so nothing was merged.';
      const p: Friend = {id, name: old ? old.name : name, owner: b.owner || (old ? old.owner : ''), mergedAt: new Date().toISOString(), visits};
      try { await store.saveFriend(p, {add: photos, drop: oldPhotos(old, photos)}); } catch (e) { return store.why(e, 'The phone is out of storage, so nothing was merged.'); }
      set({friends: swap(now.friends, id, p)}); return mergedText(p.name, old, visits, missing);
    }),
    rename: (id: string, name: string) => inTurn(async () => {
      const friend = now.friends.get(id); if (!friend) return GONE;
      const p = {...friend, name}; try { await store.saveFriend(p); } catch (e) { return store.why(e); }
      set({friends: swap(now.friends, id, p)}); return '';
    }),
    remove: (id: string) => inTurn(async () => {
      const friend = now.friends.get(id); if (!friend) return GONE;
      try { await store.removeFriend(friend); } catch (e) { return store.why(e); }
      set({friends: swap(now.friends, id, null)}); return `Removed ${friend.name}'s visits. Yours are unchanged.`;
    }),

    /* ---------- choices ---------- */
    setGoal(goal: State['goal']) { set({goal}); store.setSetting('goal', goal); },
    useMapsApp(mapsApp: string) { if (!isMapsApp(mapsApp)) return; set({mapsApp}); store.setSetting('mapsApp', mapsApp); },
    moveNear({on, ...part}: Partial<Near>, refit = true) {   // on: left out, near me stays on or off. Written once the slider stops
      const showing = on ? NEAR : on === false && now.showing.what === 'near' ? OHIO : now.showing, near = Object.keys(part).length && reach({...now.near, ...part}) || now.near;
      show(showing, {near, fit: now.fit + (refit ? 1 : 0), picking: now.picking && part.lat === undefined && on !== false}); clearTimeout(slow); slow = setTimeout(keepNear, 400);
    },
    aim(picking: boolean) { if (picking !== now.picking) set({picking, fit: now.fit + 1, open: picking ? null : now.open}); },   // the card makes way for the map
    planTrip() { showTrips(TRIPS); },
    openTrip(id: string) { const trip = cleanTrip({id}, now.trips); if (trip) showTrips({what: 'trip', ...trip}); },
    startTripAt(from: string) { const trip = now.showing.what === 'trip' && cleanTrip({id: now.showing.id, from}, now.trips); if (trip) show({what: 'trip', ...trip}, {}); },
    closeTrip() { show(OHIO, {fit: now.fit + 1}); },
    openCounty(id: CountyCode, from: Open['from']) { set({open: {id, from, n: ++opened}}); },
    closeCounty() { set({open: null}); },
    updateReady() { set({update: true}); },
  };
}
export const shared = makeShared(phone);
