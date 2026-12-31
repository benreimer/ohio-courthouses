// A route: what was asked for, and what was found. It is only data and nothing changes it, so it
// can be passed around. Only this file makes one. A trip is what is kept of it.
import type {Place} from './places.ts';
import type {End, OneWay, Point, Road, Trip} from './types.ts';

// the id of the last custom trip that was made, until it is saved under one of its own
export const CUSTOM = 'custom';
export type Ends = {from: End | null; to: End | null};
export const samePlace = (a: End | null, b: End | null) => a?.lat === b?.lat && a?.lng === b?.lng;
export const sameEnds = (a: Ends, b: Ends) => samePlace(a.from, b.from) && samePlace(a.to, b.to);
// how long each part of a drive is
export type Leg = [miles: number, minutes: number];
export type Drive = Road & {legs: Leg[]};

export type RouteRequest = {
  from: End;
  to: End;
  among: readonly Place[]; // the courthouses it may stop at. It doesn't say why not the others
  // how to choose among them: those within this many miles of the road straight there, or all
  choose: {by: 'road'; miles: number} | {by: 'all'};
};
// the drive is the one from the stop before, or from the start
export type RouteStop = {id: Place['id']; miles: number; minutes: number};
export type Route = Readonly<{
  request: RouteRequest; // what it answers
  stops: readonly RouteStop[]; // in driving order
  last: Leg; // from the last stop to the end
  miles: number; // the whole drive
  minutes: number;
  straight: Road | null; // without stopping. null if nobody needed to know
  line: readonly Point[]; // along the roads, through every stop
}>;

export function makeRoute(
  request: RouteRequest,
  straight: Road | null,
  stops: readonly Pick<Place, 'id'>[], // in driving order
  {legs, line}: Pick<Drive, 'legs' | 'line'>, // through them, from one end to the other
): Route {
  const sum = (what: 0 | 1) => legs.reduce((n, leg) => n + leg[what], 0);
  return Object.freeze({
    request,
    stops: Object.freeze(stops.map(({id}, i) => ({id, miles: legs[i]![0], minutes: legs[i]![1]}))),
    last: legs.at(-1)!,
    miles: +sum(0).toFixed(1),
    minutes: sum(1),
    straight,
    line,
  });
}
// the same route, for someone who asked in another way
export const answering = (route: Route, request: RouteRequest): Route =>
  Object.freeze({...route, request});
// A trip has the drive after each stop and not the one before, because a loop can start anywhere
export function tripFrom({request, stops, last, line}: Route, name: string): OneWay {
  const [first, ...rest] = [...stops.map(({miles, minutes}): Leg => [miles, minutes]), last];
  const {from, to} = request;
  return {
    id: CUSTOM,
    name,
    stops: stops.map(({id}, i): Trip['stops'][number] => [id, ...rest[i]!]),
    way: {from, to, first: first!, line},
  };
}
