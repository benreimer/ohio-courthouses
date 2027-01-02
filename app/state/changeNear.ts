// What can change about near me, and about where the phone is.
import {placeAt} from '../near/checkIn.ts';
import {cleanNear} from '../places/distance.ts';
import type {Near, Picking, Reach, Spotted} from '../shared/types.ts';
import {NEAR, WHOLE_MAP, type Core} from './core.ts';

// where from and how far, without whether it is on
export const reachOf = ({on, ...reach}: Near): Reach => reach;

export function nearChanges({store, get, set, keepSoon, show}: Core) {
  return {
    moveNear({on, ...part}: Partial<Near>, refit = true) {
      // on: left out, near me stays on or off. Written once the slider stops
      const showing = on
        ? NEAR
        : on === false && get().showing.what === 'near'
          ? WHOLE_MAP
          : get().showing;
      const to = Object.keys(part).length ? cleanNear({...get().near, ...part}) : null;
      const near = to ? reachOf(to) : get().near;
      show(showing, {
        near,
        fit: get().fit + (refit ? 1 : 0),
        picking: part.lat === undefined && on !== false ? get().picking : '',
      });
      keepSoon('near');
    },
    // the card makes way for the map
    aim(picking: Picking) {
      if (picking !== get().picking)
        set({picking, fit: get().fit + 1, open: picking ? null : get().open});
    },

    /* ---------- the offer to check in ---------- */
    offerCheckIn(checkIn: boolean) {
      set({checkIn, here: null});
      store.setSetting('checkIn', checkIn);
    },
    // every time the phone says where it is, whoever wanted to know. null: nowhere near
    foundAt(spot: Spotted | null) {
      const id = get().checkIn && spot ? placeAt(get().sites, spot) : null;
      set({here: id ? {id, at: Date.now()} : null});
    },
  };
}
