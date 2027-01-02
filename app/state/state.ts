// Everything more than one screen needs to know, in one place, and the only actions that can change
// it. This file has what it starts as and what the phone has kept. The actions are in a file for
// each subject, changeVisits.ts and so on, and core.ts has what they are all made with.
// Nothing in here is ever changed where it is. An action puts a new copy in its place, so a screen
// can tell what changed by comparing.
// What only one screen needs, such as how far the map is zoomed in, stays with that screen.
import * as phone from './store.ts';
import {cleanFriends} from '../friends/friends.ts';
import {NO_MAP, NO_STORAGE} from './troubleView.ts';
import {cleanVisits} from '../places/visits.ts';
import {newOwnerId} from '../shared/ids.ts';
import {cleanDrives} from '../trips/drives.ts';
import {firstSettings, readSettings} from './savedSettings.ts';
import {cleanSavedTrips} from '../trips/savedTrips.ts';
import {everyTrip} from '../trips/trips.ts';
import type {County, Site, Showing, Town, Trip} from '../shared/types.ts';
import {makeCore, NEAR, WHOLE_MAP, START} from './core.ts';
import {choiceChanges} from './changeChoices.ts';
import {friendChanges} from './changeFriends.ts';
import {listChanges} from './changeList.ts';
import {milesChanges} from './changeMiles.ts';
import {nearChanges, reachOf} from './changeNear.ts';
import {routeChanges} from './changeRoute.ts';
import {tripChanges} from './changeTrips.ts';
import {NONE, visitChanges} from './changeVisits.ts';

export function makeShared(store: typeof phone) {
  const {near, trip: _, ...choices} = firstSettings();
  const core = makeCore(store, {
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
    showing: WHOLE_MAP,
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
  });
  const {get, set, watch, inTurn} = core;
  // begin is for load alone: it says what the phone had
  const {begin, ...visits} = visitChanges(core);
  const lists = listChanges(core);
  const {pickList, chooseList} = lists;
  return {
    get,
    watch,

    setPlaces(come: {counties: County[]; sites: Site[]; towns?: Town[]; trips?: Trip[]}) {
      set({...come, byId: new Map(come.sites.map(s => [s.id, s]))});
    },
    noPlaces() {
      set({trouble: {text: NO_MAP, at: null}});
    },
    async load() {
      // what the phone has kept, with anything odd left out
      try {
        const {visits: saved, friends, settings, ...rows} = await store.loadAll();
        const mine = cleanVisits(saved, get().byId);
        const savedTrips = cleanSavedTrips(rows.savedTrips, get().byId);
        const {near, trip, ...choices} = readSettings(settings, {
          trips: everyTrip({trips: get().trips, savedTrips, custom: null}),
          by: get().byId,
        });
        const me = choices.me ?? newOwnerId();
        if (!choices.me) store.setSetting('me', me);
        const list = choices.list ?? get().list;
        const open =
          trip && lists.here(list, {trips: get().trips, savedTrips, custom: choices.custom}, trip);
        const last: Showing = open ? {what: 'trip', ...trip} : near?.on ? NEAR : get().showing;
        if (!choices.list) lists.begin(last);
        const showing = choices.list ? last : START;
        begin(mine); // if both were saved, the app was closed before near me was written as off
        set({
          ...choices,
          me,
          showing,
          near: near ? reachOf(near) : get().near,
          fit: get().fit + (showing !== get().showing ? 1 : 0),
          visits: mine,
          friends: cleanFriends(friends, get().byId),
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

    ...visits,
    ...friendChanges(core),
    ...tripChanges(core),
    ...milesChanges(core),
    ...routeChanges(core),
    ...nearChanges(core),
    pickList,
    chooseList,
    ...choiceChanges(core),
    updateReady() {
      set({update: true});
    },
  };
}
export const shared = makeShared(phone);
