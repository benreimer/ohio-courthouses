// Finds a route. A request goes in, and a route or the reason why there is none comes out. Some
// requests have a few routes for an answer, to pick from.
// It knows no form, no visits, no shared data and no screen, so anything can ask it. The route
// service is passed in, so tests give it a pretend one.
import {chooseStops, drivesThrough, needsRoad} from './chooseStops.ts';
import {answering, makeRoute, type Route, type RouteRequest, type Straight} from './route.ts';
import type {NoRoad, RouteService} from './routeService.ts';
import type {Road} from '../shared/types.ts';

// nothing close: no courthouse it may stop at is close enough. dropped: nobody wants it any more
export type NotFound = NoRoad | 'nothing close' | 'dropped';
type Routes = readonly [Route, ...Route[]];
type Answer = {ok: true; routes: Routes} | {ok: false; why: NotFound};
export type Asking = {
  straight?: Road | null; // the road straight there, if it is known, so it isn't asked for again
  onStraight?(road: Road): void; // once it has been asked for, whatever comes of the rest
  wanted?(): boolean; // asked after each answer. If not, nothing more is asked
};
export type RouteFinder = {find(request: RouteRequest, asking?: Asking): Promise<Answer>};

const none = (why: NotFound): Answer => ({ok: false, why});
// what the answer depends on. The names of its ends, and who was left out and why, are not in it
const keyOf = ({from, to, choose}: RouteRequest, among: readonly {id: string}[]) =>
  JSON.stringify([
    [from, to].map(end => [end.lat, end.lng]),
    among.map(s => s.id).sort(),
    choose.by === 'time' ? choose.extra : [],
  ]);

export function routeFinder(service: RouteService): RouteFinder {
  let last: {key: string; routes: Routes} | null = null; // so the same one again asks nothing
  return {
    async find(request, {straight: known, onStraight, wanted = () => true} = {}) {
      const {from, to, choose} = request;
      let road = known ?? null;
      if (!road && needsRoad(request)) {
        const found = await service.road([from, to]);
        if (typeof found === 'string') return none(found);
        const {line, miles, minutes} = found;
        road = {line, miles, minutes};
        onStraight?.(road);
        if (!wanted()) return none('dropped');
      }
      const among = chooseStops(request, road);
      if (!among.length) return none('nothing close');
      const key = keyOf(request, among);
      if (last?.key === key) {
        const [first, ...more] = last.routes;
        const now = (route: Route) => answering(route, request);
        return {ok: true, routes: [now(first), ...more.map(now)]};
      }
      const places = [from, ...among.map(({at: [lat, lng]}) => ({lat, lng})), to];
      let straight: Straight | null = road;
      let drives = [[0, 1, 2]]; // one stop has only one order
      if (among.length > 1 || choose.by === 'time') {
        const times = await service.times(places);
        if (typeof times === 'string') return none(times);
        if (!wanted()) return none('dropped');
        drives = drivesThrough(choose, times);
        straight ??= choose.by === 'time' ? {minutes: Math.round(times[0]!.at(-1)! / 60)} : null;
      }
      const routes: Route[] = [];
      for (const drive of drives) {
        const found = await service.road(drive.map(i => places[i]!));
        if (!wanted()) return none('dropped');
        if (typeof found === 'string') {
          // what there is already is worth having, but next time it asks again
          const [first, ...more] = routes;
          return first ? {ok: true, routes: [first, ...more]} : none(found);
        }
        const stops = drive.slice(1, -1).map(i => among[i - 1]!);
        routes.push(makeRoute(request, straight, stops, found));
      }
      const [first, ...more] = routes;
      if (!first) return none('nothing close');
      last = {key, routes: [first, ...more]};
      return {ok: true, routes: last.routes};
    },
  };
}
