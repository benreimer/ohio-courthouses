// New courthouses between two ends, in words: the button that looks for them, what each trip to
// pick from takes, and why there are none.
// No screen in here, so tests/unit can check it directly.
import {inHours} from './dates.ts';
import {noTrip} from './routeView.ts';
import {EXTRA} from './findNew.ts';
import {stopsOn, takesLine} from './tripView.ts';
import {sumOf} from './trips.ts';
import type {NotFound} from './routeFinder.ts';
import type {Place} from './places.ts';
import type {Choices, OneWay} from './types.ts';

const MOST = `${Math.max(...EXTRA) / 60} hours of extra driving`;
export const NEW = 'New courthouses';
export const LOOK_FOR_NEW = 'Look for new courthouses';
export const LOOKING_FOR_NEW = 'Looking for new ones…';
// on the form, above the button
export const OR_NEW = `Or take any road through courthouses not visited yet, with up to ${MOST}.`;
// on a finished trip, below the button
export const SENT_NEW =
  'This sends your start, your end and the courthouses not visited yet to the route service, which keeps a log.';
// above the trips to pick from
export const pickLine = ({trips: [first]}: Pick<Choices, 'trips'>) =>
  `${first!.name}, through courthouses not visited yet. Tap one to see it on the map.`;

const listed = (names: readonly string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
// straight: minutes, without stopping
export function choiceLines(trip: OneWay, straight: number, places: readonly Place[]) {
  const stops = stopsOn(trip, places);
  // any of them may have been visited since
  const left = stops.filter(p => !p.been).length;
  const more = Math.round(sumOf(trip)[1]) - Math.round(straight);
  return {
    title: !left
      ? 'Every stop visited'
      : left === 1
        ? '1 new courthouse'
        : `${left} new courthouses`,
    drive: takesLine(trip),
    more:
      more < 1
        ? 'As quick as driving straight there'
        : `${inHours(more)} longer than driving straight there`,
    where: listed(stops.map(p => p.county)),
  };
}
export const noNew = (why: NotFound) =>
  why === 'nothing close' ? `No courthouse is left to visit with up to ${MOST}.` : noTrip(why);
