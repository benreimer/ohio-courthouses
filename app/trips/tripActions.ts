// What the trip screens can ask the rest of the app to do: the list of trips, an open one, the form
// for a custom one, and the miles of a day.
import type {Spotting} from '../near/nearActions.ts';
import type {Ends} from '../routing/route.ts';
import type {NotFound} from '../routing/routeFinder.ts';
import type {PlaceId, TripId} from '../shared/ids.ts';
import type {OneWay, OpenTrip, RouteForm, Showing, Trip} from '../shared/types.ts';
import type {TwoEnds} from './findNew.ts';
import type {NoTrip} from './routeView.ts';
// null removes them. Answers '' once the phone has it, or else why it doesn't
export type MilesActions = {saveDrive(day: string, miles: number | null): Promise<string>};
// places not visited yet, by any road
export type NewActions = {
  // Goes to a few trips to pick from. Asks the route service, and answers with why there are none,
  // or null. before: the trip that is open, so back leads to it
  findNew(ends: TwoEnds, before?: Trip): Promise<NotFound | null>;
  pick(trip: OneWay): void; // opens it, in place of the custom one that wasn't saved
};
export type RouteActions = Spotting &
  Pick<NewActions, 'findNew'> & {
    routeNow(): RouteForm; // as it is this moment
    move(part: Partial<Omit<RouteForm, 'road'>>): void;
    aim(end: 'from' | 'to' | ''): void; // wait for a tap on the map, or stop waiting
    // Goes to the trip through the places along the road. Asks the route service, and answers
    // with why there is no trip, or null
    find(): Promise<NoTrip | null>;
    clear(): void; // empties it, and forgets the trip that was made from it and not saved
  };
export type TripActions = Spotting &
  MilesActions &
  NewActions & {
    showingNow(): Showing; // what is on the screen this moment
    openNow(): OpenTrip | null; // the trip that is open this moment, and the stop it starts at
    open(id: string): void; // any trip, pre-built, saved or custom
    startAt(stop: string): void;
    see(id: PlaceId): void; // that place's card
    choose(): void; // from all the trips
    back(): void; // to the screen before this one
    route(ends?: Ends): void; // make a custom one. ends: of the trip whose route is changed
    forget(): void; // the custom one that was never saved, with its route
    // save is for the open one. These three answer '' once the phone has it, or else why it doesn't
    save(name: string): Promise<string>;
    rename(id: TripId, name: string): Promise<string>;
    remove(id: TripId): Promise<string>;
    // A saved one, in the best order and with the drive as it is now. Asks the route service, and
    // answers with what to tell the person, or '' if they have closed the trip
    recalculate(id: TripId): Promise<string>;
    close(): void; // back to the whole map
  };
