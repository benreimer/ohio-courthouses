// What can change about saved trips, and which trip is open.
import {notSaved} from './troubleView.ts';
import {isTripId, type TripId} from '../shared/ids.ts';
import {placesOf} from '../places/places.ts';
import {newSavedTrip} from '../trips/savedTrips.ts';
import {NO_TRIP} from '../trips/savedTripsView.ts';
import {CUSTOM, sameEnds} from '../routing/route.ts';
import {EMPTY_FORM} from '../trips/routeForm.ts';
import {cleanTrip, everyTrip, tripOf} from '../trips/trips.ts';
import type {OneWay, SavedTrip} from '../shared/types.ts';
import {swap, type Core} from './core.ts';

export function tripChanges({
  store,
  get,
  set,
  inTurn,
  keep,
  keepCustom,
  show,
  goTo,
  closeTrips,
}: Core) {
  type Change = Partial<Pick<SavedTrip, 'name' | 'from'> & Pick<OneWay, 'stops' | 'way'>>;
  const changeTrip = (id: TripId, change: Change) =>
    inTurn(async () => {
      const was = get().savedTrips.get(id);
      if (!was) return NO_TRIP;
      const trip = {...was, ...change, updatedAt: new Date().toISOString()};
      try {
        await store.saveTrip(trip);
      } catch (e) {
        return notSaved(store.isFull(e));
      }
      set({savedTrips: swap(get().savedTrips, id, trip)});
      return '';
    });

  const isOpen = (id: string) => {
    const {showing} = get();
    return showing.what === 'trip' && showing.id === id;
  };

  return {
    // Each answers '' once the phone has it, or else why it doesn't. Until then
    // nothing on the screen changes.
    saveTrip(name: string) {
      // the trip that is open now, even if another one is by the time its turn comes
      const {showing} = get();
      const trip =
        showing.what === 'trip' && !isTripId(showing.id) ? tripOf(get(), showing.id) : undefined;
      return inTurn(async () => {
        if (showing.what !== 'trip' || !trip) return NO_TRIP;
        const own = newSavedTrip({trip, from: showing.from, name, places: placesOf(get())});
        try {
          await store.saveTrip(own);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        const savedTrips = swap(get().savedTrips, own.id, own);
        // a custom one has a name of its own now, so it isn't kept twice
        const custom = get().custom === trip ? null : get().custom;
        // and the next one starts empty, unless its start or end has been filled in already
        const done = trip.id === CUSTOM && !!trip.way && sameEnds(get().route, trip.way);
        const also = {savedTrips, custom, route: done ? EMPTY_FORM : get().route};
        if (isOpen(trip.id)) show({what: 'trip', id: own.id, from: own.from}, also);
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
        if (!get().savedTrips.has(id)) return NO_TRIP;
        try {
          await store.removeTrip(id);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        const savedTrips = swap(get().savedTrips, id, null);
        if (isOpen(id)) goTo({what: 'trips'}, {savedTrips});
        else set({savedTrips});
        return '';
      }),

    planTrip() {
      goTo({what: 'trips'});
    },
    back() {
      // one that was just made came from the form or the choices, and those are still as they were
      const {showing, choices} = get();
      if (showing.what === 'trip' && showing.made)
        return goTo({what: choices && showing.made === 'choices' ? 'choices' : 'route'});
      if (showing.what !== 'choices') return goTo({what: 'trips'});
      // the trip they were looked for from, if the phone still has it. A saved one may have another
      // name by now, and one that wasn't saved has made way for the one that was picked
      const before = choices?.before;
      const still = before && tripOf(get(), before.id);
      if (still && (still === before || isTripId(still.id)))
        goTo({what: 'trip', ...cleanTrip({id: still.id}, [still])!});
      else goTo({what: 'route'});
    },
    openTrip(id: string) {
      const trip = cleanTrip({id}, everyTrip(get()));
      if (trip) goTo({what: 'trip', ...trip});
    },
    startTripAt(from: string) {
      const {showing} = get();
      const trip = showing.what === 'trip' && cleanTrip({id: showing.id, from}, everyTrip(get()));
      if (!trip) return;
      show({what: 'trip', ...trip}, {});
      // a saved trip keeps its start
      if (isTripId(trip.id))
        changeTrip(trip.id, {from: trip.from}).then(why => {
          if (why) set({trouble: {text: why, at: null}});
        });
    },
    closeTrip() {
      closeTrips();
    },
  };
}
