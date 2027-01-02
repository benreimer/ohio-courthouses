// The route service: the only file that knows which one it is and how to ask it. Another one would
// need another file like this. It is a free service for light use, run by volunteers:
// https://map.project-osrm.org/about.html
// It answers with what was asked for, or with the reason there is none, and routeView.ts has the
// words for that.
import {thinned} from './roadLine.ts';
import type {Drive, Leg} from './route.ts';
import type {Point} from '../shared/types.ts';
type Spot = {lat: number; lng: number};
export type RouteService = {
  road(places: readonly Spot[]): Promise<Drive | NoRoad>; // through them, in this order
  // How long the drive is from each of them to each other one, in seconds. The way back can differ
  times(places: readonly Spot[]): Promise<number[][] | NoRoad>;
};
// no signal, no answer in time, too many questions or an answer that makes no sense, no road
export type NoRoad = 'offline' | 'slow' | 'busy' | 'none';
const SERVICE = 'https://router.project-osrm.org/';
// It may turn around at a stop. Or else it drives on until it can, and takes longer than the drive
// times say
const DRAWN = '?overview=full&geometries=geojson&continue_straight=false';
const APART = 1100; // one question a second is what it allows
const short = (n: number) => +n.toFixed(4); // about 30 feet, which is all a road needs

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
// every place to every place. null is how it says that there is no road between two of them
function readTimes(rows: unknown, places: number): number[][] | 'none' | null {
  const full = (row: unknown): row is unknown[] => Array.isArray(row) && row.length === places;
  if (!full(rows) || !rows.every(full)) return null;
  const all = rows.flat();
  if (!all.every(n => n === null || (Number.isFinite(n) && (n as number) >= 0))) return null;
  return all.includes(null) ? 'none' : (rows as number[][]);
}
const through = (places: readonly Spot[]) =>
  places.map(p => `${short(p.lng)},${short(p.lat)}`).join(';');

export function routeService(ask: typeof fetch = fetch, patience = 20000): RouteService {
  let turn: Promise<unknown> = Promise.resolve();
  // read: null for an answer that makes no sense
  function question<T>(
    path: string,
    read: (answer: unknown) => T | NoRoad | null,
  ): Promise<T | NoRoad> {
    let apart: Promise<unknown>;
    const mine = turn.then(async (): Promise<T | NoRoad> => {
      apart = new Promise(ok => setTimeout(ok, APART));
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
    turn = mine.then(() => apart);
    return mine;
  }
  return {
    road: places =>
      question(`route/v1/driving/${through(places)}${DRAWN}&skip_waypoints=true`, answer =>
        readDrive((answer as {routes: Line[]}).routes[0]!, places.length - 1),
      ),
    times: places =>
      question(
        `table/v1/driving/${through(places)}?annotations=duration&skip_waypoints=true`,
        answer => readTimes((answer as {durations: unknown}).durations, places.length),
      ),
  };
}
