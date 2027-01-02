// Trips: loops that stop at each place once, and custom ones that run one way. Which stop is
// next, what the panel says, and the answers for the list and the map. The order of the stops is
// worked out in trips.ts.
// No screen in here, so tests/unit can check it directly.
import {milesInWords, shortMiles} from '../places/distance.ts';
import {inHours} from '../shared/dates.ts';
import {marksOf} from './routeView.ts';
import {stopsOf, sumOf, type Stop} from './trips.ts';
import type {Several} from '../places/directions.ts';
import type {Place} from '../places/places.ts';
import type {Search} from '../places/search.ts';
import type {Kind, Road, Trip, Way} from '../shared/types.ts';
import type {NoSpot} from '../near/location.ts';
import {noSpot} from '../near/locationView.ts';
export type OnTrip = Place & {stop: Stop};

/* ---------- the stops, with what is known about each place ---------- */
export function stopsOn(trip: Trip, places: readonly Place[], from?: string): OnTrip[] {
  const at = new Map(places.map(p => [p.id, p]));
  return stopsOf(trip, from).flatMap(stop => {
    const place = at.get(stop.id);
    return place ? [{...place, stop}] : [];
  });
}
// On the menu of where to start. The name of a site is long enough without its town
export const startName = ({kind, name, town}: Pick<Place, 'kind' | 'name' | 'town'>) =>
  kind === 'courthouse' ? `${name}, ${town}` : name;
export const nextOf = (stops: readonly OnTrip[]) => stops.find(p => !p.been);
export function tripSearch(stops: readonly OnTrip[], trip: Trip): Search {
  const {way} = trip;
  const at = new Map(stops.map(p => [p.id, p.stop]));
  const n = (p: Place) => at.get(p.id)?.n ?? Infinity;
  return {
    byName: false,
    after: backLine(stops, trip),
    fact: () => '',
    includes: p => at.has(p.id),
    order: (a, b) => n(a) - n(b),
    number: p => String(at.get(p.id)?.n ?? ''),
    label(p) {
      const stop = at.get(p.id);
      return !stop
        ? ''
        : stop.n === 1 && !way
          ? 'Start'
          : `${shortMiles(stop.miles)} · ${stop.minutes} min`;
    },
    empty: (tab, ready) =>
      !ready
        ? ''
        : tab === 'done'
          ? 'No visits on this trip yet.'
          : 'Every stop on this trip is visited.',
    map: {
      circle: null,
      dots: false,
      stops: stops.map(p => p.id),
      road: way ? way.line : [],
      marks: way ? marksOf(way) : [],
      next: nextOf(stops)?.id ?? null,
    },
  };
}

/* ---------- words ---------- */
const drive = ({miles}: Pick<Stop, 'miles'>) => milesInWords(miles).toLowerCase();
const about = ({minutes}: Pick<Stop, 'minutes'>) =>
  minutes === 1 ? 'about 1 minute' : `about ${minutes} minutes`;
export function takesLine(trip: Trip): string {
  const [miles, minutes] = sumOf(trip);
  return [
    `${Math.round(miles).toLocaleString('en-US')} miles`,
    trip.way ? `about ${inHours(minutes)}` : `${trip.hours[0]} to ${trip.hours[1]} hours`,
  ].join(' · ');
}
export const tripLine = (trip: Trip) =>
  `${trip.stops.length === 1 ? '1 stop' : `${trip.stops.length} stops`} · ${takesLine(trip)}`;
// in a sentence, for a trip that runs one way
export function driveLine(trip: Pick<Trip, 'stops' | 'way'>): string {
  const [miles, minutes] = sumOf(trip);
  return `${milesInWords(miles).toLowerCase()}, about ${inHours(minutes)}`;
}
// road: straight there, without the stops. It is only known until the trip is saved
export function addedLine(trip: Trip, road: Road | null): string {
  if (!road) return '';
  const [miles, minutes] = sumOf(trip);
  const more = Math.round(minutes) - Math.round(road.minutes);
  return more < 1
    ? ''
    : `The stops add ${milesInWords(miles - road.miles).toLowerCase()} and about ${inHours(more)} to driving straight there.`;
}
export const daysLine = (trip: Trip) =>
  !trip.way && trip.days
    ? `About ${trip.days} days, at 8 hours a day with 10 minutes at each stop.`
    : '';
export const doneLine = (stops: readonly OnTrip[]) =>
  `${stops.filter(p => p.been).length} of ${stops.length} visited`;
// The button that opens several stops in the maps app. left: all there are, also if not all fit.
// It is the trip only if its end comes too. A loop has none, and the way back isn't in the link
export function severalLine({stops, end, name}: Several, left: number, all: number): string {
  const started = left < all;
  const trip = started ? 'Rest of the trip' : 'Whole trip';
  const some = `${stops < left ? 'Next' : started ? 'Last' : 'All'} ${stops} stops`;
  return `${end ? trip : some} in ${name}`;
}
// when nothing on it is left. A friend's visits can count too
export const doneWith = (stops: readonly Pick<Place, 'visit'>[]) =>
  stops.every(p => p.visit)
    ? "You've visited every stop on this trip."
    : 'Every stop on this trip has been visited.';
// The miles are from the spot itself, so it isn't called by the town that is close to it
const startOf = ({from}: Way) => (from.spot ? 'your start' : from.town);
const endOf = ({to}: Way) => (to.spot ? "where you're going" : to.town);
export function nextLine(stops: readonly OnTrip[], way?: Way) {
  // null when every stop is visited
  const next = nextOf(stops);
  if (!next) return null;
  const {stop} = next;
  const before = stops[stop.n - 2];
  return {
    title: `Next stop, ${stop.n} of ${stops.length}`,
    name: `${next.called}, ${next.town}`,
    drive:
      before || way
        ? `${milesInWords(stop.miles)} from ${before?.name ?? startOf(way!)}, ${about(stop)}`
        : 'Your first stop',
  };
}
export function backLine([first]: readonly OnTrip[], {way, stops}: Trip): string {
  // what comes after the last stop
  if (!first) return '';
  if (!way) return `Then back to ${first.called}: ${drive(first.stop)}, ${about(first.stop)}.`;
  const [, miles, minutes] = stops.at(-1)!;
  return `Then on to ${endOf(way)}: ${drive({miles})}, ${about({minutes})}.`;
}

export const DRIVING = "Driving time only. Traffic, stops and breaks aren't included.";
const WHICH: Record<Kind, string> = {
  courthouse:
    "Each stop is the county's main courthouse. Some no longer hold court, so check ahead if you want to go inside.",
  presidential:
    'Some sites close for the winter or on some weekdays. The card of each one has its website.',
};
const TOGETHER =
  'The button below Directions opens the stops you have left in your maps app, ten at a time and from where you are.';
const ITS_OWN =
  "That app picks its own roads, so its miles and times differ. If it only takes one stop at a time, the button isn't there.";
const STAY = "Places you've already visited stay in the trip and in its totals.";
const ABOUT = {
  loop: (list: Kind) => [
    "Miles and hours cover the whole loop, back to your first stop. Getting to the first stop isn't included.",
    STAY,
    'Hours are a range because two route services gave different times. The minutes for each stop are from the slower one. Your drive may differ.',
    "Worked out in December 2026. Roadwork, closures and tolls aren't included, so follow your maps app on the day.",
    WHICH[list],
    `${TOGETHER} ${ITS_OWN}`,
    "The line on the map joins the stops in order. It doesn't follow the roads.",
    "The order keeps driving time short. It doesn't consider scenery or opening hours.",
    "Regions follow ServeOhio's county list.",
  ],
  oneWay: (list: Kind) => [
    "Miles and hours cover the drive from your start, through every stop, to where you're going.",
    STAY,
    'The times come from one route service. Your drive may differ.',
    "Roadwork, closures and tolls aren't included, so follow your maps app on the day.",
    WHICH[list],
    `${TOGETHER} B comes last. ${ITS_OWN}`,
    'The line on the map follows the roads.',
    'The stops are in the order that keeps the driving time short. A trip made before version 1.7.0 has them in the order they lie along the road.',
  ],
};
// its own start or end isn't in a backup, so neither is the drive there
const AFTER_RESTORE =
  'If this trip came back from a backup, your own start or end is the closest town, and the drive there is rounded and drawn as a straight line.';
export const aboutLines = ({way}: Pick<Trip, 'way'>, list: Kind) =>
  !way
    ? ABOUT.loop(list)
    : [...ABOUT.oneWay(list), ...(way.from.spot || way.to.spot ? [AFTER_RESTORE] : [])];
export const noStart = (why: NoSpot) =>
  noSpot(why, {
    or: 'pick a stop',
    pick: 'Pick a stop instead.',
    start: 'Pick a stop to start from instead.',
  });
