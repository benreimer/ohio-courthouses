// The form for a custom trip: what is on it, what it asks for, and what of it that the phone kept
// still makes sense. Finding the route is a job for routeFinder.ts.
import {chooseStops} from './chooseStops.ts';
import {closestTown, milesBetween} from './distance.ts';
import {amount, cleanEnd, cleanRoad} from './keptRoads.ts';
import {sameEnds, type RouteRequest} from './route.ts';
import type {Place} from './places.ts';
import type {End, RouteForm, Town, Unchecked} from './types.ts';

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
const wantedOf = (
  {miles, unseen}: Pick<RouteForm, 'miles' | 'unseen'>,
  places: readonly Place[],
): Pick<RouteRequest, 'among' | 'choose'> => ({
  among: unseen ? places.filter(p => !p.been) : places,
  choose: {by: 'road', miles},
});
export const requestFrom = (form: RouteForm, places: readonly Place[]): RouteRequest | null =>
  form.from && form.to ? {from: form.from, to: form.to, ...wantedOf(form, places)} : null;
// the courthouses it would stop at, as soon as the road is known
export const closeTo = (form: RouteForm, places: readonly Place[]): Place[] =>
  form.road ? chooseStops(wantedOf(form, places), form.road) : [];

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
