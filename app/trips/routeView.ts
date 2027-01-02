// Making a custom trip: what its form says, and what the map draws while a spot is picked on it.
// No screen in here, so tests/unit can check it directly.
import {inHours} from '../shared/dates.ts';
import {many, wordsOf} from '../places/listsView.ts';
import {visitedPart} from '../near/nearView.ts';
import {closeTo, tooClose} from './routeForm.ts';
import {EVERYWHERE, type Mark, type Search} from '../places/search.ts';
import type {NotFound} from '../routing/routeFinder.ts';
import type {Place} from '../places/places.ts';
import type {End, Road, RouteForm} from '../shared/types.ts';

export const endName = ({town, spot}: End) => (spot ? (town ? `Near ${town}` : 'Your spot') : town);
// for a custom trip. A spot that is close to no town is only yours
export const tripName = ({from, to}: {from: End; to: End}) =>
  `${from.town || 'Your spot'} to ${to.town || 'your spot'}`;
export const marksOf = ({from, to}: Pick<RouteForm, 'from' | 'to'>): Mark[] => [
  ...(from ? [{mark: 'A', at: [from.lat, from.lng]} as const] : []),
  ...(to ? [{mark: 'B', at: [to.lat, to.lng]} as const] : []),
];
// The form has no list, and has the map only while a spot is picked on it. So nothing is left out
export function routeSearch(route: Pick<RouteForm, 'from' | 'to'>): Search {
  return {...EVERYWHERE, map: {...EVERYWHERE.map, marks: marksOf(route)}};
}

/* ---------- the form ---------- */
export function missing({from, to}: Pick<RouteForm, 'from' | 'to'>): string {
  // what it still needs before it can look, or ''
  if (!from && !to) return "Choose where you start and where you're going.";
  if (!from) return 'Choose where you start.';
  if (!to) return "Choose where you're going.";
  return tooClose(from, to) ? 'Those two places are the same. Choose another one.' : '';
}
export const roadLine = ({miles, minutes}: Road) => {
  const n = Math.max(1, Math.round(miles));
  return `${n === 1 ? '1 mile' : `${n} miles`}, ${inHours(minutes)} if you drive straight there.`;
};
export function foundOnRoute(route: RouteForm, places: readonly Place[], ready: boolean): string {
  // ready: the visits have loaded, so it is known what is left
  const {road, miles, unseen} = route;
  if (!road) return '';
  const all = closeTo({...route, unseen: false}, places);
  const left = all.filter(p => !p.been).length;
  const reach = miles === 1 ? '1 mile' : `${miles} miles`;
  const words = wordsOf(places);
  if (!all.length) return `No ${words.many} within ${reach} of this road. Try a longer distance.`;
  if (!unseen)
    return `${many(words, all.length)} within ${reach} of this road${visitedPart(all.length, left, ready)}.`;
  return left
    ? `${many(words, left)} within ${reach} of this road that you have left to visit.`
    : `You have visited every ${words.one} within ${reach} of this road.`;
}
// incomplete: the form has no start or no end yet
export type NoTrip = NotFound | 'incomplete';
// '' if there is nothing to add: the form says itself that nothing is close or what is missing, and
// nobody is waiting for an answer that was dropped
export const noTrip = (why: NoTrip) =>
  ({
    offline: "Couldn't reach the route service. Make sure you have a signal, then try again.",
    slow: "The route service didn't answer. Try again in a minute.",
    busy: 'The route service is busy or has a problem. Try again in a minute.',
    none: "The route service didn't find a road between those places. Try others close by.",
    'nothing close': '',
    dropped: '',
    incomplete: '',
  })[why];
export const LOOKING = 'Looking for the road…';
export const MAKING_TRIP = 'Working out the drive…';
export const SENT =
  'Your start, your end and the stops are sent to a free route service, which keeps a log. To look for new ones, the places not visited yet are sent instead of the stops. Nothing else leaves this phone.';
export const NOT_SAVED_YET = 'Not saved yet';
export const NOT_KEPT = 'The next custom trip takes its place.';
