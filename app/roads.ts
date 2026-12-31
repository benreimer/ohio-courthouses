// Asks the route service for the road through some places. It is a free service for light use, run
// by volunteers: https://map.project-osrm.org/about.html
// It answers with a road, or with the reason there is none, and routeView.ts has the words for it.
import {thinned, type Drive, type Leg} from './routes.ts';
import type {Point} from './types.ts';
// no signal, no answer in time, too many questions or an answer that makes no sense, no road
export type NoRoad = 'offline' | 'slow' | 'busy' | 'none';
const SERVICE = 'https://router.project-osrm.org/route/v1/driving/';
const APART = 1100; // one question a second is what it allows
const short = (n: number) => +n.toFixed(4); // about 30 feet, which is all a road needs

type Part = {distance: number; duration: number};
// ?? NaN: null would count as 0
const leg = ({distance, duration}: Part): Leg => [
  +((distance ?? NaN) / 1609.344).toFixed(1),
  Math.round((duration ?? NaN) / 60),
];
function read(text: string, parts: number): Drive | null {
  // anything odd makes this fail, or leaves out a number
  try {
    const [route] = JSON.parse(text).routes as (Part & {
      legs: Part[];
      geometry: {coordinates: [lng: number, lat: number][]};
    })[];
    const line = route!.geometry.coordinates.map(([lng, lat]): Point => [lat, lng]);
    const legs = route!.legs.map(leg);
    const [miles, minutes] = leg(route!);
    return line.length > 1 &&
      legs.length === parts &&
      [miles, minutes, ...legs.flat()].every(Number.isFinite)
      ? {line: thinned(line), miles, minutes, legs}
      : null;
  } catch {
    return null;
  }
}
let turn: Promise<unknown> = Promise.resolve();
export function findRoad(
  places: readonly {lat: number; lng: number}[],
  ask: typeof fetch = fetch,
  patience = 20000,
): Promise<Drive | NoRoad> {
  const through = places.map(p => `${short(p.lng)},${short(p.lat)}`).join(';');
  const mine = turn.then(async (): Promise<Drive | NoRoad> => {
    try {
      const reply = await ask(
        `${SERVICE}${through}?overview=full&geometries=geojson&skip_waypoints=true`,
        {signal: AbortSignal.timeout(patience)},
      );
      if (reply.status === 400) return 'none'; // it looked, and there is no road
      return (reply.ok && read(await reply.text(), places.length - 1)) || 'busy';
    } catch (e) {
      return (e as Error)?.name === 'TimeoutError' ? 'slow' : 'offline';
    }
  });
  // only the next question has to wait for this
  turn = mine.then(() => new Promise(ok => setTimeout(ok, APART)));
  return mine;
}
