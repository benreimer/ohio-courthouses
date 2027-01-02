// The form for a custom trip: what is on it, what it asks for, and what of it that the phone kept
// still makes sense. Finding the route is a job for routeFinder.ts.
import {chooseStops} from '../routing/chooseStops.ts';
import {closestTown, milesBetween} from '../places/distance.ts';
import {amount, cleanEnd, cleanRoad} from '../routing/keptRoads.ts';
import {sameEnds, type RouteRequest} from '../routing/route.ts';
import type {Place} from '../places/places.ts';
import type {End, RouteForm, Town, Unchecked} from '../shared/types.ts';

export const FARTHEST_OFF = 50;
const NAMED_WITHIN = 25; // miles from a town. A spot farther out isn't named after it
export const EMPTY_FORM: RouteForm = {from: null, to: null, miles: 10, unseen: false, road: null};
// nothing has been filled in, so there is nothing to clear
export const isEmptyForm = ({from, to, miles, unseen}: RouteForm) =>
  !from && !to && miles === EMPTY_FORM.miles && !unseen;
// Whether they lead to the same trip. The road between the ends follows from the rest
export const sameForm = (a: RouteForm, b: RouteForm) =>
  sameEnds(a, b) && a.miles === b.miles && a.unseen === b.unseen;

/* ---------- its ends ---------- */
export const townEnd = ([town, lat, lng]: Town): End => ({lat, lng, town, spot: false});
export function spotEnd(towns: readonly Town[], {lat, lng}: {lat: number; lng: number}): End {
  const best = closestTown(towns, lat, lng);
  return {lat, lng, town: best && best.away <= NAMED_WITHIN ? best.town[0] : '', spot: true};
}
export const tooClose = (a: End, b: End) => milesBetween(a.lat, a.lng, b.lat, b.lng) < 1;

/* ---------- what it asks for ---------- */
export const requestFrom = (
  {from, to, miles, unseen}: RouteForm,
  places: readonly Place[],
): RouteRequest | null =>
  from &&
  to && {
    from,
    to,
    among: unseen ? places.filter(p => !p.been) : places,
    choose: {by: 'road', miles},
  };
// the courthouses it would stop at, as soon as the road is known
export function closeTo(form: RouteForm, places: readonly Place[]): Place[] {
  const request = requestFrom(form, places);
  return request && form.road ? chooseStops(request, form.road) : [];
}

/* ---------- what the phone kept of it ---------- */
export function cleanForm(saved: unknown): RouteForm | null {
  if (!saved || typeof saved !== 'object') return null;
  const {from, to, miles, unseen, road} = saved as Unchecked<RouteForm>;
  const ends = {from: cleanEnd(from), to: cleanEnd(to)};
  return {
    ...ends,
    miles:
      amount(miles) && miles >= 1 && miles <= FARTHEST_OFF ? Math.round(miles) : EMPTY_FORM.miles,
    unseen: unseen === true,
    road: ends.from && ends.to ? cleanRoad(road) : null,
  };
}
