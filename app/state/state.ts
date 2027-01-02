// Everything more than one screen needs to know, in one place, and the
// only actions that can change it.
// Nothing in here is ever changed where it is. An action puts a new copy in its place, so a screen
// can tell what changed by comparing.
// What only one screen needs, such as how far the map is zoomed in, stays with that screen.
import * as phone from './store.ts';
import {pictureIn, type BackupFile} from '../backup/backup.ts';
import {planRestore} from '../backup/restore.ts';
import {restoredText} from '../backup/backupView.ts';
import {cleanFriends, nextColor, oldPhotos, planMerge, replacedBy} from '../friends/friends.ts';
import {GONE, mergedText, NOTHING_MERGED, removedText} from '../friends/friendsView.ts';
import {NO_MAP, NO_STORAGE, notMerged, notRestored, notSaved} from './troubleView.ts';
import {cleanVisits} from '../places/visits.ts';
import {
  driveId,
  isTripId,
  newFriendId,
  newOwnerId,
  newPhotoId,
  type FriendId,
  type PlaceId,
  type TripId,
} from '../shared/ids.ts';
import {placeAt} from '../near/checkIn.ts';
import {isMapsApp} from '../places/directions.ts';
import {cleanNear} from '../places/distance.ts';
import {cleanDrives} from '../trips/drives.ts';
import {firstSettings, readSettings} from './savedSettings.ts';
import {nearOf} from '../near/nearView.ts';
import {placesOf} from '../places/places.ts';
import {cleanSavedTrips, newSavedTrip} from '../trips/savedTrips.ts';
import {NO_TRIP} from '../trips/savedTripsView.ts';
import {CUSTOM, sameEnds, type Ends} from '../routing/route.ts';
import {EMPTY_FORM} from '../trips/routeForm.ts';
import {cleanTrip, everyTrip, onTrips, tripOf, tripsOn} from '../trips/trips.ts';
import type {
  Choices,
  Color,
  County,
  Site,
  Friend,
  Kind,
  Near,
  OneWay,
  Open,
  Picking,
  Reach,
  Road,
  RouteForm,
  SavedTrip,
  Showing,
  Spotted,
  State,
  Town,
  Trip,
  Visit,
} from '../shared/types.ts';

const NONE: State['adding'] = new Map();
const OHIO: Showing = {what: 'ohio'};
const NEAR: Showing = {what: 'near'};
const START: Showing = {what: 'start'};
// where from and how far, without whether it is on
const reachOf = ({on, ...reach}: Near): Reach => reach;

export function makeShared(store: typeof phone) {
  const {near, trip: _, ...choices} = firstSettings();
  let now: State = {
    counties: [],
    sites: [],
    byId: new Map(),
    towns: [],
    trips: [],
    visits: new Map(),
    friends: new Map(),
    savedTrips: new Map(),
    drives: new Map(),
    ...choices,
    showing: OHIO,
    choices: null,
    near: reachOf(near),
    ready: false,
    trouble: null,
    open: null,
    adding: NONE,
    picking: '',
    fit: 0,
    update: false,
    here: null,
  };
  const watching = new Set<() => void>();
  function set(part: Partial<State>) {
    if ((Object.keys(part) as (keyof State)[]).every(k => Object.is(part[k], now[k]))) return;
    now = {...now, ...part};
    for (const tell of [...watching]) tell();
  }
  const swap = <K, T>(all: ReadonlyMap<K, T>, id: K, x: T | null | undefined) => {
    const next = new Map(all);
    if (x) next.set(id, x);
    else next.delete(id);
    return next;
  };
  // written once a slider stops, or at once by whatever can't wait
  const slow: {near?: ReturnType<typeof setTimeout>; route?: ReturnType<typeof setTimeout>} = {};
  let opened = 0;
  let under = OHIO; // what the trips were opened from, and what closing them goes back to
  let behind = OHIO; // what the start screen was opened from, and what a list opens on
  // your visits as the phone has them. now.visits runs ahead of this while a save is being written
  let kept: State['visits'] = now.visits;

  // Shown at once, and taken back if the phone can't write it. also: what
  // else changes at the same moment
  async function save(
    id: PlaceId,
    visit: Visit | null,
    {add = [], drop = []}: phone.Pictures = {},
    also: Partial<State> = {},
  ) {
    const v = visit && {...visit, updatedAt: new Date().toISOString()};
    // before anyone is told, so a screen that asks for a new photo gets it
    const job = store.saveVisit(id, v, {add, drop});
    set({visits: swap(now.visits, id, v), trouble: null, ...also});
    try {
      await job;
      kept = swap(kept, id, v);
      return true;
    } catch (e) {
      // or else it has changed again since, and that change stays
      const current = now.visits.get(id) === (v ?? undefined);
      set({
        visits: current ? swap(now.visits, id, kept.get(id)) : now.visits,
        trouble: {text: notSaved(store.isFull(e)), at: id},
      });
      return false;
    }
  }

  // restores, backups, and changes to friends and saved trips are made one at a time, so each
  // starts from what the one before it left
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>) => {
    const mine = turn.then(job);
    turn = mine.catch(() => {});
    return mine;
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
  // whether a trip is on that list
  type AllTrips = Parameters<typeof everyTrip>[0];
  const here = (
    list: Kind,
    all: Partial<AllTrips> & Pick<AllTrips, 'trips' | 'savedTrips'>,
    {id}: {id: string},
  ) => tripsOn(list, everyTrip({custom: null, ...all}), now.byId).some(t => t.id === id);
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
      under = now.showing === START ? OHIO : now.showing;
    show(showing, {open: null, picking: '', fit: now.fit + 1, ...also});
    if (nearOf(now).on !== was) keep('near'); // near me has gone off, or is on again
  }
  // the form with these ends. Others than it has need another road
  const formWith = ({from, to}: Ends): RouteForm =>
    sameEnds(now.route, {from, to}) ? now.route : {...now.route, from, to, road: null};
  type Change = Partial<Pick<SavedTrip, 'name' | 'from'> & Pick<OneWay, 'stops' | 'way'>>;
  const changeTrip = (id: TripId, change: Change) =>
    inTurn(async () => {
      const was = now.savedTrips.get(id);
      if (!was) return NO_TRIP;
      const trip = {...was, ...change, updatedAt: new Date().toISOString()};
      try {
        await store.saveTrip(trip);
      } catch (e) {
        return notSaved(store.isFull(e));
      }
      set({savedTrips: swap(now.savedTrips, id, trip)});
      return '';
    });

  return {
    get: () => now,
    // tell runs after every change. Returns how to stop
    watch: (tell: () => void) => {
      watching.add(tell);
      return () => {
        watching.delete(tell);
      };
    },

    setPlaces(come: {counties: County[]; sites: Site[]; towns?: Town[]; trips?: Trip[]}) {
      set({...come, byId: new Map(come.sites.map(s => [s.id, s]))});
    },
    noPlaces() {
      set({trouble: {text: NO_MAP, at: null}});
    },
    async load() {
      // what the phone has kept, with anything odd left out
      try {
        const {visits, friends, settings, ...rows} = await store.loadAll();
        const mine = cleanVisits(visits, now.byId);
        const savedTrips = cleanSavedTrips(rows.savedTrips, now.byId);
        const {near, trip, ...choices} = readSettings(settings, {
          trips: everyTrip({trips: now.trips, savedTrips, custom: null}),
          by: now.byId,
        });
        const me = choices.me ?? newOwnerId();
        if (!choices.me) store.setSetting('me', me);
        const list = choices.list ?? now.list;
        const open =
          trip && here(list, {trips: now.trips, savedTrips, custom: choices.custom}, trip);
        const last: Showing = open ? {what: 'trip', ...trip} : near?.on ? NEAR : now.showing;
        // asked once, and what was open waits until a list is chosen
        if (!choices.list) behind = last;
        const showing = choices.list ? last : START;
        kept = mine; // if both were saved, the app was closed before near me was written as off
        set({
          ...choices,
          me,
          showing,
          near: near ? reachOf(near) : now.near,
          fit: now.fit + (showing !== now.showing ? 1 : 0),
          visits: mine,
          friends: cleanFriends(friends, now.byId),
          savedTrips,
          drives: cleanDrives(rows.drives),
          ready: true,
        });
      } catch {
        set({trouble: {text: NO_STORAGE, at: null}});
      }
    },

    // For whatever has to see everything as it is on the phone, such as a backup. Nothing is
    // restored or merged until it is done.
    atRest: <T>(look: () => Promise<T>) =>
      inTurn(async () => {
        await store.settled();
        return look();
      }),

    /* ---------- your visits ---------- */
    // visit: null removes it. add and drop are photos, and photo ids. Answers whether it was saved.
    saveVisit: (id: PlaceId, visit: Visit | null, pictures: phone.Pictures = {}) =>
      save(id, visit, pictures),
    async addPhotos(
      id: PlaceId,
      files: readonly File[],
      shrink: (file: File) => Promise<ArrayBuffer>,
    ): Promise<number> {
      // one at a time, each onto the visit as it is by then. Answers how many couldn't be read
      const coming = (more: number) => {
        const adding = swap(now.adding, id, (now.adding.get(id) ?? 0) + more);
        return {adding: adding.size ? adding : NONE};
      };
      let bad = 0;
      set(coming(files.length));
      for (const file of files) {
        let data: ArrayBuffer | null = null;
        try {
          data = await shrink(file);
        } catch {
          bad++;
        }
        const v = now.visits.get(id);
        const photo = newPhotoId(); // no visit: it was removed in the meantime
        if (data && v)
          await save(
            id,
            {...v, photoIds: [...v.photoIds, photo]},
            {add: [{id: photo, type: 'image/jpeg', data}]},
            coming(-1),
          );
        else set(coming(-1));
      }
      return bad;
    },
    restore: (b: BackupFile) =>
      inTurn(async () => {
        try {
          await store.settled();
          const was = now.visits;
          const had = kept;
          const plan = planRestore(b, now.byId, was, now.savedTrips, now.drives);
          const back: typeof plan.spare = []; // photos the phone had lost
          for (const x of plan.spare) if (!pictureIn(await store.photo(x.photo.id))) back.push(x);
          const at = new Date().toISOString();
          const trips = plan.trips.map(t => ({...t, updatedAt: at}));
          const changed = [...plan.take.map(([id]) => id), ...back.map(x => x.id)];
          const put = [...changed, ...plan.drives.map(d => driveId(d.day))];
          const restored = put.length
            ? {...now.restored, ...Object.fromEntries(put.map(id => [id, at]))}
            : now.restored;
          const photos = [...plan.photos, ...back.map(x => x.photo)];
          await store.applyRestore({...plan, photos, trips}, restored);
          // one marked in the meantime was written after this, so it stays
          const bring = (into: State['visits'], before: State['visits']) => {
            const all = new Map(into);
            for (const [id, v] of plan.take) if (all.get(id) === before.get(id)) all.set(id, v);
            return all;
          };
          const visits = bring(now.visits, was);
          kept = bring(kept, had);
          const me = b.owner && b.owner !== now.me && !now.lastBackup ? b.owner : now.me;
          // a new phone carries on as the same person
          if (me !== now.me) store.setSetting('me', me);
          const {open} = now;
          // the card starts over, so it looks for its photos again
          const anew = open && changed.includes(open.id);
          const savedTrips = trips.length
            ? new Map([...now.savedTrips, ...trips.map(t => [t.id, t] as const)])
            : now.savedTrips;
          set({
            visits,
            savedTrips,
            drives: plan.drives.length
              ? new Map([...now.drives, ...plan.drives.map(d => [d.day, d] as const)])
              : now.drives,
            me,
            restored,
            trouble: null,
            // a badge from a backup is no news
            open: open && {...open, n: anew ? ++opened : open.n, had: visits},
          });
          return restoredText({...plan, back: back.length});
        } catch (e) {
          return notRestored(store.isFull(e));
        }
      }),
    backedUp(at: string) {
      set({lastBackup: at, tripsBackup: at});
      store.setSetting('lastBackup', at);
      store.setSetting('tripsBackup', at);
    },

    /* ---------- friends ---------- */
    // Each takes an id and looks the friend up when its turn comes, because the screen
    // may still show them as they were.
    // friend: who it is, if the screen knew them. color: only if one was picked
    merge: (b: BackupFile, friend: FriendId | undefined, name: string, color?: Color) =>
      inTurn(async () => {
        const friends = [...now.friends.values()];
        const old = replacedBy(b.owner, friend, name, friends);
        const id = old ? old.id : newFriendId();
        const {visits, photos, missing, strangers} = planMerge(b, now.byId, id, old);
        if (!Object.keys(visits).length) return NOTHING_MERGED;
        const p: Friend = {
          id,
          name: old ? old.name : name,
          color: color ?? old?.color ?? nextColor(friends),
          owner: b.owner || (old ? old.owner : ''),
          mergedAt: new Date().toISOString(),
          visits,
        };
        try {
          await store.saveFriend(p, {add: photos, drop: oldPhotos(old, visits)});
        } catch (e) {
          return notMerged(store.isFull(e));
        }
        // someone new is shown at once, whoever was picked before
        const showFriend = old ? now.showFriend : '';
        if (showFriend !== now.showFriend) store.setSetting('showFriend', showFriend);
        set({friends: swap(now.friends, id, p), showFriend});
        return mergedText(p.name, old, visits, missing, strangers);
      }),
    edit: (id: FriendId, change: Partial<Pick<Friend, 'name' | 'color'>>) =>
      inTurn(async () => {
        const friend = now.friends.get(id);
        if (!friend) return GONE;
        const p = {...friend, ...change};
        try {
          await store.saveFriend(p);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        set({friends: swap(now.friends, id, p)});
        return '';
      }),
    remove: (id: FriendId) =>
      inTurn(async () => {
        const friend = now.friends.get(id);
        if (!friend) return GONE;
        try {
          await store.removeFriend(friend);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        set({friends: swap(now.friends, id, null)});
        return removedText(friend.name);
      }),

    /* ---------- saved trips ---------- */
    // Each answers '' once the phone has it, or else why it doesn't. Until then
    // nothing on the screen changes.
    saveTrip(name: string) {
      // the trip that is open now, even if another one is by the time its turn comes
      const {showing} = now;
      const trip =
        showing.what === 'trip' && !isTripId(showing.id) ? tripOf(now, showing.id) : undefined;
      return inTurn(async () => {
        if (showing.what !== 'trip' || !trip) return NO_TRIP;
        const own = newSavedTrip({trip, from: showing.from, name, places: placesOf(now)});
        try {
          await store.saveTrip(own);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        const savedTrips = swap(now.savedTrips, own.id, own);
        // a custom one has a name of its own now, so it isn't kept twice
        const custom = now.custom === trip ? null : now.custom;
        // and the next one starts empty, unless its start or end has been filled in already
        const done = trip.id === CUSTOM && !!trip.way && sameEnds(now.route, trip.way);
        const also = {savedTrips, custom, route: done ? EMPTY_FORM : now.route};
        if (now.showing.what === 'trip' && now.showing.id === trip.id)
          show({what: 'trip', id: own.id, from: own.from}, also);
        else set(also);
        if (trip.id === CUSTOM && !custom) keepCustom(null);
        if (done) keep('route');
        return '';
      });
    },
    renameTrip: (id: TripId, name: string) => changeTrip(id, {name}),
    // the same trip with another drive, which starts at its first stop
    driveTrip: (id: TripId, {stops, way}: Pick<OneWay, 'stops' | 'way'>) =>
      changeTrip(id, {stops, way, from: stops[0]![0]}),
    removeTrip: (id: TripId) =>
      inTurn(async () => {
        if (!now.savedTrips.has(id)) return NO_TRIP;
        try {
          await store.removeTrip(id);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        const savedTrips = swap(now.savedTrips, id, null);
        if (now.showing.what === 'trip' && now.showing.id === id)
          goTo({what: 'trips'}, {savedTrips});
        else set({savedTrips});
        return '';
      }),

    /* ---------- miles driven ---------- */
    // null removes them. Answers '' once the phone has it, or else why it doesn't
    saveDrive: (day: string, miles: number | null) =>
      inTurn(async () => {
        const drive = miles === null ? null : {day, miles, updatedAt: new Date().toISOString()};
        try {
          await (drive ? store.saveDrive(drive) : store.removeDrive(day));
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        set({drives: swap(now.drives, day, drive)});
        return '';
      }),

    /* ---------- choices ---------- */
    pickList() {
      if (now.showing !== START) behind = now.showing;
      goTo(START);
    },
    chooseList(list: Kind) {
      // near me stays on, because it is about where you are. A trip only if it is on this list
      const trip = behind.what === 'trip' ? behind : null;
      const stays = !trip || here(list, now, trip);
      if (!stays) store.setSetting('trip', null);
      if (list !== now.list || now.showing === START) store.setSetting('list', list);
      goTo(stays ? behind : OHIO, {list});
      behind = OHIO;
    },
    setGoal(goal: State['goal']) {
      set({goal});
      store.setSetting('goal', goal);
    },
    showOnly(showFriend: State['showFriend']) {
      set({showFriend});
      store.setSetting('showFriend', showFriend);
    },
    useMapsApp(mapsApp: string) {
      if (!isMapsApp(mapsApp)) return;
      set({mapsApp});
      store.setSetting('mapsApp', mapsApp);
    },
    moveNear({on, ...part}: Partial<Near>, refit = true) {
      // on: left out, near me stays on or off. Written once the slider stops
      const showing = on ? NEAR : on === false && now.showing.what === 'near' ? OHIO : now.showing;
      const to = Object.keys(part).length ? cleanNear({...now.near, ...part}) : null;
      const near = to ? reachOf(to) : now.near;
      show(showing, {
        near,
        fit: now.fit + (refit ? 1 : 0),
        picking: part.lat === undefined && on !== false ? now.picking : '',
      });
      keepSoon('near');
    },
    // the card makes way for the map
    aim(picking: Picking) {
      if (picking !== now.picking)
        set({picking, fit: now.fit + 1, open: picking ? null : now.open});
    },
    planTrip() {
      goTo({what: 'trips'});
    },
    back() {
      // one that was just made came from the form or the choices, and those are still as they were
      const {showing, choices} = now;
      if (showing.what === 'trip' && showing.made)
        return goTo({what: choices && showing.made === 'choices' ? 'choices' : 'route'});
      if (showing.what !== 'choices') return goTo({what: 'trips'});
      // the trip they were looked for from, if the phone still has it. A saved one may have another
      // name by now, and one that wasn't saved has made way for the one that was picked
      const before = choices?.before;
      const still = before && tripOf(now, before.id);
      if (still && (still === before || isTripId(still.id)))
        goTo({what: 'trip', ...cleanTrip({id: still.id}, [still])!});
      else goTo({what: 'route'});
    },

    /* ---------- a custom trip ---------- */
    planRoute(ends: Ends = now.route) {
      // ends: of the trip whose route is changed, or left out to go on from the last one
      goTo({what: 'route'}, {route: formWith(ends)});
      keepSoon('route');
    },
    offerTrips(choices: Choices) {
      // the form gets their ends, for whoever wants to change those
      goTo({what: 'choices'}, {choices, route: formWith(choices.trips[0]!.way)});
      keepSoon('route');
    },
    moveRoute(part: Partial<Omit<RouteForm, 'road'>>) {
      // another start or end needs another road
      const moved = !!(part.from || part.to);
      const {picking} = now;
      const tapped = (picking === 'from' || picking === 'to') && !!part[picking];
      set({
        route: {...now.route, ...part, road: moved ? null : now.route.road},
        picking: tapped ? '' : picking,
      });
      keepSoon('route');
    },
    startOver() {
      // both can say where someone lives, so they go from the phone too
      set({route: EMPTY_FORM, custom: null, choices: null, picking: ''});
      keep('route');
      keepCustom(null);
    },
    // ends: the ones it was looked up for. If they have changed since, it is of no use
    foundRoad(ends: Ends, {line, miles, minutes}: Road) {
      if (!sameEnds(now.route, ends)) return;
      set({route: {...now.route, road: {line, miles, minutes}}});
      keep('route');
    },
    makeTrip(custom: OneWay, made: 'route' | 'choices' = 'route') {
      // opened at once, in place of the last one that wasn't saved
      keepCustom(custom);
      goTo({what: 'trip', id: custom.id, from: custom.stops[0]![0], made}, {custom});
    },
    openTrip(id: string) {
      const trip = cleanTrip({id}, everyTrip(now));
      if (trip) goTo({what: 'trip', ...trip});
    },
    startTripAt(from: string) {
      const trip =
        now.showing.what === 'trip' && cleanTrip({id: now.showing.id, from}, everyTrip(now));
      if (!trip) return;
      show({what: 'trip', ...trip}, {});
      // a saved trip keeps its start
      if (isTripId(trip.id))
        changeTrip(trip.id, {from: trip.from}).then(why => {
          if (why) set({trouble: {text: why, at: null}});
        });
    },
    closeTrip() {
      goTo(under);
    },
    openPlace(id: PlaceId, from: Open['from']) {
      set({open: {id, from, n: ++opened, had: now.visits}});
    },
    closePlace() {
      set({open: null});
    },
    updateReady() {
      set({update: true});
    },

    /* ---------- the offer to check in ---------- */
    offerCheckIn(checkIn: boolean) {
      set({checkIn, here: null});
      store.setSetting('checkIn', checkIn);
    },
    // every time the phone says where it is, whoever wanted to know. null: nowhere near
    foundAt(spot: Spotted | null) {
      const id = now.checkIn && spot ? placeAt(now.sites, spot) : null;
      set({here: id ? {id, at: Date.now()} : null});
    },
  };
}
export const shared = makeShared(phone);
