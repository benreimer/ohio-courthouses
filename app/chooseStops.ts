// Which courthouses a route stops at, of those it may. Each way to choose is a function in here.
import {milesOff} from './roadLine.ts';
import type {Place} from './places.ts';
import type {RouteRequest} from './route.ts';
import type {Road} from './types.ts';

const nearRoad = ({line}: Pick<Road, 'line'>, miles: number, among: readonly Place[]): Place[] =>
  among.filter(p => milesOff(line, p.at) <= miles);

export const chooseStops = (
  {among, choose}: Pick<RouteRequest, 'among' | 'choose'>,
  straight: Pick<Road, 'line'>,
): Place[] => nearRoad(straight, choose.miles, among);
