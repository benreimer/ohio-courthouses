// Which courthouses a route stops at, of those it may, and in which order. That takes two steps,
// because some ways to choose have to know first how long the drives between them are: the ones to
// ask about, and then the drive through them, or a few of those to pick from.
import {bestOrder, type Times} from './bestOrder.ts';
import {milesBetween} from '../places/distance.ts';
import {mostStops} from './mostStops.ts';
import {milesOff} from './roadLine.ts';
import type {Place} from '../places/places.ts';
import type {RouteRequest} from './route.ts';
import type {Road} from '../shared/types.ts';

// the route service takes about 100 places in one question, and two of them are the ends
const MOST_AT_ONCE = 98;

const nearRoad = ({line}: Pick<Road, 'line'>, miles: number, among: readonly Place[]): Place[] =>
  among.filter(p => milesOff(line, p.at) <= miles);
function closestToTheWay({from, to, among}: RouteRequest): Place[] {
  const far = ({at: [lat, lng]}: Place) =>
    milesBetween(from.lat, from.lng, lat, lng) + milesBetween(lat, lng, to.lat, to.lng);
  return [...among].sort((a, b) => far(a) - far(b)).slice(0, MOST_AT_ONCE);
}

// whether the road straight there has to be known first
export const needsRoad = ({choose}: Pick<RouteRequest, 'choose'>) => choose.by === 'road';
export function chooseStops(request: RouteRequest, straight: Pick<Road, 'line'> | null): Place[] {
  const {among, choose} = request;
  switch (choose.by) {
    case 'all':
      return [...among];
    case 'road':
      return straight ? nearRoad(straight, choose.miles, among) : [];
    case 'time':
      return closestToTheWay(request);
  }
}
// times: in seconds, between the start, each of those and the end. The answer has the numbers they
// have in there, from the start to the end, and is empty if there is no time for any of them
export function drivesThrough(choose: RouteRequest['choose'], times: Times): number[][] {
  if (choose.by !== 'time') return [bestOrder(times)];
  const straight = times[0]!.at(-1)!;
  const drives: number[][] = [];
  for (const extra of choose.extra) {
    const drive = mostStops(times, straight + 60 * extra);
    // a longer drive is only worth it for more of them
    if (drive.length > (drives.at(-1)?.length ?? 2)) drives.push(drive);
  }
  return drives;
}
