// What can change about which list is open, and what is switched on in Everything.
import {everyTrip, tripsOn} from '../trips/trips.ts';
import {afterSwitch} from '../places/lists.ts';
import type {ListId, Showing} from '../shared/types.ts';
import {WHOLE_MAP, START, type Core} from './core.ts';

export function listChanges({store, get, set, goTo}: Core) {
  let behind = WHOLE_MAP; // what the start screen was opened from, and what a list opens on
  // whether a trip is on that list
  type AllTrips = Parameters<typeof everyTrip>[0];
  const here = (
    list: ListId,
    all: Partial<AllTrips> & Pick<AllTrips, 'trips' | 'savedTrips'>,
    {id}: {id: string},
  ) => tripsOn(list, everyTrip({custom: null, ...all}), get().byId).some(t => t.id === id);
  return {
    here,
    // asked once, and what was open waits until a list is chosen
    begin(last: Showing) {
      behind = last;
    },
    pickList() {
      if (get().showing !== START) behind = get().showing;
      goTo(START);
    },
    chooseList(list: ListId) {
      // near me stays on, because it is about where you are. A trip only if it is on this list
      const trip = behind.what === 'trip' ? behind : null;
      const stays = !trip || here(list, get(), trip);
      if (!stays) store.setSetting('trip', null);
      if (list !== get().list || get().showing === START) store.setSetting('list', list);
      goTo(stays ? behind : WHOLE_MAP, {list});
      behind = WHOLE_MAP;
    },
    switchList(list: ListId) {
      const off = afterSwitch(get().off, list);
      store.setSetting('off', off);
      set({off});
    },
  };
}
