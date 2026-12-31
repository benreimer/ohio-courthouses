// Finds a route. A request goes in, and a route or the reason why there is none comes out.
// It knows no form, no visits, no shared data and no screen, so anything can ask it. The route
// service is passed in, so tests give it a pretend one.
import {bestOrder} from './bestOrder.ts';
import {chooseStops, needsRoad} from './chooseStops.ts';
import {answering, makeRoute, sameEnds, type Route, type RouteRequest} from './route.ts';
import type {NoRoad, RouteService} from './routeService.ts';
import type {Road} from './types.ts';

// nothing close: no courthouse it may stop at is close enough. dropped: nobody wants it any more
export type NotFound = NoRoad | 'nothing close' | 'dropped';
type Answer = {ok: true; route: Route} | {ok: false; why: NotFound};
export type Asking = {
  straight?: Road | null; // the road straight there, if it is known, so it isn't asked for again
  onStraight?(road: Road): void; // once it has been asked for, whatever comes of the rest
  wanted?(): boolean; // asked after each answer. If not, nothing more is asked
};
export type RouteFinder = {find(request: RouteRequest, asking?: Asking): Promise<Answer>};

const none = (why: NotFound): Answer => ({ok: false, why});
const ids = (stops: readonly {id: string}[]) =>
  stops
    .map(s => s.id)
    .sort()
    .join();

export function routeFinder(service: RouteService): RouteFinder {
  let last: Route | null = null; // so the same one again asks nothing
  return {
    async find(request, {straight: known, onStraight, wanted = () => true} = {}) {
      const {from, to} = request;
      let straight = known ?? null;
      if (!straight && needsRoad(request)) {
        const road = await service.road([from, to]);
        if (typeof road === 'string') return none(road);
        const {line, miles, minutes} = road;
        straight = {line, miles, minutes};
        onStraight?.(straight);
        if (!wanted()) return none('dropped');
      }
      const chosen = chooseStops(request, straight);
      if (!chosen.length) return none('nothing close');
      if (last && sameEnds(last.request, request) && ids(last.stops) === ids(chosen))
        return {ok: true, route: answering(last, request)};
      let stops = chosen;
      const spots = () => [from, ...stops.map(({at: [lat, lng]}) => ({lat, lng})), to];
      if (stops.length > 1) {
        const times = await service.times(spots());
        if (typeof times === 'string') return none(times);
        if (!wanted()) return none('dropped');
        // without the two ends
        stops = bestOrder(times)
          .slice(1, -1)
          .map(i => chosen[i - 1]!);
      }
      const drive = await service.road(spots());
      if (typeof drive === 'string') return none(drive);
      if (!wanted()) return none('dropped');
      last = makeRoute(request, straight, stops, drive);
      return {ok: true, route: last};
    },
  };
}
