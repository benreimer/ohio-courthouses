// Making a custom trip: what its panel says, and its answers for the list, the map and the card.
// No screen in here, so tests/unit can check it directly.
import {milesInWords} from './distance.ts';
import {inHours} from './dates.ts';
import {visitedPart} from './nearView.ts';
import {onTheWay, tooClose} from './routes.ts';
import {EVERYWHERE, type Mark, type Search} from './search.ts';
import type {NoRoad} from './roads.ts';
import type {Place} from './places.ts';
import type {End, Road, Route} from './types.ts';

export const endName = ({town, spot}: End) => (spot ? (town ? `Near ${town}` : 'Your spot') : town);
// for a custom trip. A spot that is close to no town is only yours
export const tripName = ({from, to}: {from: End; to: End}) =>
  `${from.town || 'Your spot'} to ${to.town || 'your spot'}`;
export const marksOf = ({from, to}: Pick<Route, 'from' | 'to'>): Mark[] => [
  ...(from ? [{mark: 'A', at: [from.lat, from.lng]} as const] : []),
  ...(to ? [{mark: 'B', at: [to.lat, to.lng]} as const] : []),
];
export function routeSearch(route: Route, places: readonly Place[]): Search {
  const {road} = route;
  const marks = marksOf(route);
  // nothing is left out until there is a road
  if (!road) return {...EVERYWHERE, map: {...EVERYWHERE.map, marks}};
  const found = new Map(onTheWay(route, places).map(p => [p.id, p]));
  const mile = (p: Place) => found.get(p.id)?.mile ?? Infinity;
  const said = (p: Place, words: (mile: number, off: number) => string) => {
    const on = found.get(p.id);
    return on ? words(Math.round(on.mile), on.off) : '';
  };
  return {
    byName: false,
    after: '',
    number: () => '',
    includes: p => found.has(p.id),
    order: (a, b) => mile(a) - mile(b),
    label: p =>
      said(p, (at, off) => `Mile ${at} · ${off < 1 ? 'on the way' : `${Math.round(off)} mi off`}`),
    fact: p =>
      said(p, (at, off) =>
        off < 1
          ? `On the way, at mile ${at}.`
          : `${milesInWords(off)} off the road, at mile ${at}.`,
      ),
    empty: (tab, ready) =>
      !ready
        ? ''
        : tab === 'done'
          ? route.unseen
            ? 'The ones you have visited are left out.'
            : 'No visits along this road yet.'
          : tab === 'todo' && found.size
            ? 'Every courthouse along this road is visited.'
            : 'No courthouses to show along this road.',
    map: {circle: null, dots: true, stops: [], road: road.line, marks, next: null},
  };
}

/* ---------- the panel ---------- */
export function missing({from, to}: Pick<Route, 'from' | 'to'>): string {
  // what it still needs before it can look, or ''
  if (!from && !to) return "Choose where you start and where you're going.";
  if (!from) return 'Choose where you start.';
  if (!to) return "Choose where you're going.";
  return tooClose(from, to) ? 'Those two places are the same. Choose another one.' : '';
}
export const roadLine = ({miles, minutes}: Road) => {
  const n = Math.max(1, Math.round(miles));
  return `${n === 1 ? '1 mile' : `${n} miles`}, ${inHours(minutes)} without stopping.`;
};
export function foundOnRoute(route: Route, places: readonly Place[], ready: boolean): string {
  // ready: the visits have loaded, so it is known what is left
  const {road, miles, unseen} = route;
  if (!road) return '';
  const all = onTheWay({...route, unseen: false}, places);
  const left = all.filter(p => !p.been).length;
  const reach = miles === 1 ? '1 mile' : `${miles} miles`;
  const many = (n: number) => (n === 1 ? '1 courthouse' : `${n} courthouses`);
  if (!all.length) return `No courthouses within ${reach} of this road. Try a longer distance.`;
  if (!unseen)
    return `${many(all.length)} within ${reach} of this road${visitedPart(all.length, left, ready)}.`;
  return left
    ? `${many(left)} within ${reach} of this road that you have left to visit.`
    : `You have visited every courthouse within ${reach} of this road.`;
}
export const noRoad = (why: NoRoad) =>
  ({
    offline: "Couldn't reach the route service. Make sure you have a signal, then try again.",
    slow: "The route service didn't answer. Try again in a minute.",
    busy: 'The route service is busy or has a problem. Try again in a minute.',
    none: "The route service didn't find a road between those places. Try others close by.",
  })[why];
export const makeHint = (n: number) =>
  `Works out the drive ${n === 1 ? 'with that stop' : `through all ${n}`} and shows it on the map. It isn't saved until you tap Save this trip.`;
export const LOOKING = 'Looking for the road…';
export const MAKING_TRIP = 'Working out the drive…';
export const SENT =
  'Your start, your end and the stops are sent to a free route service, which keeps a log. Nothing else leaves this phone.';
export const NOT_SAVED_YET = 'Not saved yet';
export const NOT_KEPT = `${NOT_SAVED_YET}. The next custom trip takes its place.`;
