// Asks the route service for the road through some places. It is a free service for light use, run
// by volunteers: https://map.project-osrm.org/about.html
// It answers with a road, or with the reason there is none, and routeView.ts has the words for it.
import {thinned, type Drive, type Leg} from './routes.ts';
import type {Point} from './types.ts';
// no signal, no answer in time, too many questions or an answer that makes no sense, no road
export type NoRoad = 'offline' | 'slow' | 'busy' | 'none';
const SERVICE = 'https://router.project-osrm.org/';
const DRAWN = '?overview=full&geometries=geojson';
const APART = 1100; // one question a second is what it allows
const short = (n: number) => +n.toFixed(4); // about 30 feet, which is all a road needs
type Spot = {lat: number; lng: number};

type Part = {distance: number; duration: number};
type Line = Part & {legs: Part[]; geometry: {coordinates: [lng: number, lat: number][]}};
// ?? NaN: null would count as 0
const leg = ({distance, duration}: Part): Leg => [
  +((distance ?? NaN) / 1609.344).toFixed(1),
  Math.round((duration ?? NaN) / 60),
];
function readDrive(found: Line, parts: number): Drive | null {
  // anything odd makes this fail, or leaves out a number
  const line = found.geometry.coordinates.map(([lng, lat]): Point => [lat, lng]);
  const legs = found.legs.map(leg);
  const [miles, minutes] = leg(found);
  return line.length > 1 &&
    legs.length === parts &&
    [miles, minutes, ...legs.flat()].every(Number.isFinite)
    ? {line: thinned(line), miles, minutes, legs}
    : null;
}
function readOrder(at: number[]): number[] | null {
  // at: when each place comes. Turned into which one comes when, if each of them comes once
  const order = at.map((_, i) => at.indexOf(i));
  const last = at.length - 1;
  return !order.includes(-1) && order[0] === 0 && order[last] === last ? order : null;
}

let turn: Promise<unknown> = Promise.resolve();
// read: null for an answer that makes no sense
function question<T>(
  path: string,
  read: (answer: unknown) => T | null,
  ask: typeof fetch,
  patience: number,
): Promise<T | NoRoad> {
  const mine = turn.then(async (): Promise<T | NoRoad> => {
    let text: string;
    try {
      const reply = await ask(SERVICE + path, {signal: AbortSignal.timeout(patience)});
      if (reply.status === 400) return 'none'; // it looked, and there is no road
      if (!reply.ok) return 'busy';
      text = await reply.text();
    } catch (e) {
      return (e as Error)?.name === 'TimeoutError' ? 'slow' : 'offline';
    }
    try {
      return read(JSON.parse(text)) ?? 'busy';
    } catch {
      return 'busy';
    }
  });
  // only the next question has to wait for this
  turn = mine.then(() => new Promise(ok => setTimeout(ok, APART)));
  return mine;
}
const through = (places: readonly Spot[]) =>
  places.map(p => `${short(p.lng)},${short(p.lat)}`).join(';');

// the road through some places, in the order they are given
export const findRoad = (
  places: readonly Spot[],
  ask: typeof fetch = fetch,
  patience = 20000,
): Promise<Drive | NoRoad> =>
  question(
    `route/v1/driving/${through(places)}${DRAWN}&skip_waypoints=true`,
    answer => readDrive((answer as {routes: Line[]}).routes[0]!, places.length - 1),
    ask,
    patience,
  );
// The road from the first of them to the last, through the others in the order that takes the least
// time. order: which one of the places comes when
export type Tour = Drive & {order: number[]};
export const findTour = (
  places: readonly Spot[],
  ask: typeof fetch = fetch,
  patience = 20000,
): Promise<Tour | NoRoad> =>
  question(
    `trip/v1/driving/${through(places)}${DRAWN}&source=first&destination=last&roundtrip=false`,
    answer => {
      const {trips, waypoints} = answer as {
        trips: Line[];
        waypoints: {waypoint_index: number}[];
      };
      const drive = readDrive(trips[0]!, places.length - 1);
      const at = waypoints.map(w => w.waypoint_index);
      const order = at.length === places.length ? readOrder(at) : null;
      return drive && order && {...drive, order};
    },
    ask,
    patience,
  );
