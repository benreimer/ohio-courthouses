// What can change about the custom trip that is being made.
import {sameEnds, type Ends} from '../routing/route.ts';
import {EMPTY_FORM} from '../trips/routeForm.ts';
import type {Choices, OneWay, Road, RouteForm} from '../shared/types.ts';
import type {Core} from './core.ts';

export function routeChanges({get, set, keep, keepSoon, keepCustom, goTo}: Core) {
  // the form with these ends. Others than it has need another road
  const formWith = ({from, to}: Ends): RouteForm =>
    sameEnds(get().route, {from, to}) ? get().route : {...get().route, from, to, road: null};
  return {
    planRoute(ends: Ends = get().route) {
      // ends: of the trip whose route is changed, or left out to go on from the last one
      goTo({what: 'route'}, {route: formWith(ends)});
      keepSoon('route');
    },
    offerTrips(choices: Choices) {
      // the form gets their ends, for whoever wants to change those
      goTo({what: 'choices'}, {choices, route: formWith(choices.trips[0]!.way)});
      keepSoon('route');
    },
    moveRoute(part: Partial<Omit<RouteForm, 'road'>>) {
      // another start or end needs another road
      const moved = !!(part.from || part.to);
      const {picking} = get();
      const tapped = (picking === 'from' || picking === 'to') && !!part[picking];
      set({
        route: {...get().route, ...part, road: moved ? null : get().route.road},
        picking: tapped ? '' : picking,
      });
      keepSoon('route');
    },
    startOver() {
      // both can say where someone lives, so they go from the phone too
      set({route: EMPTY_FORM, custom: null, choices: null, picking: ''});
      keep('route');
      keepCustom(null);
    },
    // ends: the ones it was looked up for. If they have changed since, it is of no use
    foundRoad(ends: Ends, {line, miles, minutes}: Road) {
      if (!sameEnds(get().route, ends)) return;
      set({route: {...get().route, road: {line, miles, minutes}}});
      keep('route');
    },
    makeTrip(custom: OneWay, made: 'route' | 'choices' = 'route') {
      // opened at once, in place of the last one that wasn't saved
      keepCustom(custom);
      goTo({what: 'trip', id: custom.id, from: custom.stops[0]![0], made}, {custom});
    },
  };
}
