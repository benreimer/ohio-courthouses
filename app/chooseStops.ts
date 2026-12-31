// Which courthouses a route stops at, of those it may. Each way to choose is a function in here.
import {milesOff} from './roadLine.ts';
import type {Place} from './places.ts';
import type {RouteRequest} from './route.ts';
import type {Road} from './types.ts';

const nearRoad = ({line}: Pick<Road, 'line'>, miles: number, among: readonly Place[]): Place[] =>
  among.filter(p => milesOff(line, p.at) <= miles);

type Wanted = Pick<RouteRequest, 'among' | 'choose'>;
// whether the road straight there has to be known first
export const needsRoad = ({choose}: Pick<Wanted, 'choose'>) => choose.by === 'road';
export const chooseStops = (
  {among, choose}: Wanted,
  straight: Pick<Road, 'line'> | null,
): Place[] => {
  if (choose.by === 'all') return [...among];
  return straight ? nearRoad(straight, choose.miles, among) : [];
};
