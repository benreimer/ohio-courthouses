// Near me: what its panel says, and its answers for the list, the map and the card. No screen in
// here, so tests/unit can check it directly.
import {milesBetween, milesInWords, nearestTown, shortMiles} from '../places/distance.ts';
import {timeInWords} from '../shared/dates.ts';
import {many, wordsOf} from '../places/listsView.ts';
import type {Place} from '../places/places.ts';
import type {Search} from '../places/search.ts';
import type {Near, Start, State, Town} from '../shared/types.ts';
import type {NoSpot, Spot} from './location.ts';
import {noSpot} from './locationView.ts';

// as its panel knows it, and as the phone keeps it
export const nearOf = ({showing, near}: Pick<State, 'showing' | 'near'>): Near => ({
  ...near,
  on: showing.what === 'near',
});
// it is on, and knows where to start from
export const nearing = (near: Near): near is Near & Start => near.on && near.lat !== undefined;
export const spotLabel = (towns: readonly Town[], {lat, lng}: Spot) => {
  const town = nearestTown(towns, lat, lng);
  return town ? 'your spot near ' + town : 'your spot';
};
const closestFirst = ({lat, lng}: Start, places: readonly Place[]) =>
  places
    .map(p => ({...p, miles: milesBetween(lat, lng, ...p.at)}))
    .sort((a, b) => a.miles - b.miles);

export function nearSearch(near: Near & Start, places: readonly Place[]): Search {
  const list = closestFirst(near, places);
  const away = new Map(list.map(p => [p.id, p.miles]));
  const miles = (p: Place) => away.get(p.id) ?? Infinity;
  return {
    byName: false,
    after: '',
    number: () => '',
    includes: p => miles(p) <= near.miles,
    order: (a, b) => miles(a) - miles(b),
    label: p => shortMiles(miles(p)),
    fact: p => `${milesInWords(miles(p))} from ${near.label}.`,
    empty(tab) {
      const next = list.find(p => !p.been);
      if (tab === 'done') return 'No visits in this range yet.';
      return next
        ? `Nothing left to visit in this range. The closest one left is ${next.called}, ${milesInWords(next.miles).toLowerCase()} away.`
        : '';
    },
    map: {circle: near, dots: true, stops: [], road: [], marks: [], next: null},
  };
}

/* ---------- the panel ---------- */
// how many of them are visited, to go at the end of a line
export const visitedPart = (all: number, left: number, ready: boolean) =>
  !ready
    ? ''
    : left === all
      ? ', none visited yet'
      : left
        ? `, ${left} not visited`
        : all === 1
          ? ', already visited'
          : ', all visited';
export function foundLine(near: Near, places: Place[], ready: boolean): string {
  // ready: the visits have loaded, so it is known what is left
  if (!nearing(near)) return '';
  const list = closestFirst(near, places);
  const n = list.filter(p => p.miles <= near.miles);
  const left = n.filter(p => !p.been).length;
  const reach = near.miles === 1 ? '1 mile' : near.miles + ' miles';
  const [closest] = list;
  const words = wordsOf(places);
  if (!n.length)
    return (
      `No ${words.many} within ${reach} of ${near.label}.` +
      (closest
        ? ` The closest is ${closest.called}, ${milesInWords(closest.miles).toLowerCase()} away.`
        : '')
    );
  return `${many(words, n.length)} within ${reach} of ${near.label}${visitedPart(n.length, left, ready)}.`;
}
export const noSpotNear = (why: NoSpot) =>
  noSpot(why, {
    or: 'type a town',
    pick: 'Type a town or tap the map.',
    start: 'Type a town to start from instead.',
  });
export function hintLine({
  near,
  towns,
  finding,
  why,
  now = new Date(),
}: {
  near: Near;
  towns: readonly Town[];
  finding: boolean;
  why: NoSpot | null;
  now?: Date;
}): string {
  // why: the phone couldn't be found just now
  if (why) return noSpotNear(why);
  if (finding) return '';
  if (!nearing(near)) return 'Use your location, tap your spot on the map, or type a town.';
  const at = near.gps && timeInWords(near.setAt, now);
  return near.gps
    ? `Near ${nearestTown(towns, near.lat, near.lng)}${at ? ', found ' + at : ''}.`
    : '';
}
// far enough to be worth moving the map for
export const moved = (near: Near, to: Spot) =>
  !nearing(near) || !near.gps || milesBetween(to.lat, to.lng, near.lat, near.lng) > 0.25;
export const sameStart = (a: Near, b: Near) =>
  a.on === b.on && a.lat === b.lat && a.lng === b.lng && a.label === b.label;
export const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
