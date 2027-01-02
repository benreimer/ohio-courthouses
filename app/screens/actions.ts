// What each part of the screen can ask the rest of the app to do. screens.tsx
// supplies these, mostly from state.ts.
import type {FriendId, PlaceId, TripId} from '../shared/ids.ts';
import type {BackupFile} from '../backup/backup.ts';
import type {NoSpot} from '../near/location.ts';
import type {Found} from '../updates/updates.ts';
import type {NoTrip} from '../trips/routeView.ts';
import type {NotFound} from '../routing/routeFinder.ts';
import type {TwoEnds} from '../trips/findNew.ts';
import type {Ends} from '../routing/route.ts';
import type {
  Color,
  Friend,
  Kind,
  Near,
  OneWay,
  OpenTrip,
  RouteForm,
  Showing,
  Spotted,
  Start,
  Trip,
  Visit,
} from '../shared/types.ts';
// photos that a visit lists and the phone no longer has. place: as it is called in a sentence
export type Lost = {place: string; photos: number};
// a backup that has been made, the moment it is from, and what couldn't go in it
export type Finished = {file: File; at: string; lost: Lost[]};
type Typing = {finishTyping(): void}; // saves a note that is still being typed
// Every time the phone says where it is, for the offer to check in. null: nowhere near Ohio
type Spotting = {foundAt(spot: Spotted | null): void};
// Restore, merge, edit and remove answer with what to tell the person. A failed save is
// told too, and changes nothing.
export type BackupActions = Typing & {
  backup(): Promise<Finished>;
  backedUp(at: string): void; // the file is safely out of the app
  spreadsheet(): File;
  restore(b: BackupFile): Promise<string>;
};
export type FriendsActions = Typing & {
  // friend and id: the friend's id, never a copy of the friend, which could be out of date
  // color: only if one was picked
  merge(b: BackupFile, friend: FriendId | undefined, name: string, color?: Color): Promise<string>;
  edit(id: FriendId, change: Partial<Pick<Friend, 'name' | 'color'>>): Promise<string>;
  remove(id: FriendId): Promise<string>;
};
export type MapsActions = {useMapsApp(app: string): void};
export type SettingsActions = MapsActions & {
  // the switch. Answers with why the phone wasn't found, or null
  offerCheckIn(on: boolean): Promise<NoSpot | null>;
};
export type UpdateActions = {
  checkForUpdate(): Promise<Found>;
  reload(): void; // opens the new version, once everything typed is saved
};
export type ListActions = {
  pick(): void; // leaves for the start screen, where the lists are
  choose(list: Kind): void;
};
export type PlanActions = {plan(): void}; // leaves the menu for the trips
export type NumbersActions = {openNumbers(): void};
// null removes them. Answers '' once the phone has it, or else why it doesn't
export type MilesActions = {saveDrive(day: string, miles: number | null): Promise<string>};
export type CardActions = Typing &
  MapsActions & {
    // your visit as it is this moment, with any note still being typed.
    // Ask for this before changing it
    visitNow(id: PlaceId): Visit | null;
    // null removes it, and drop deletes photos
    save(id: PlaceId, visit: Visit | null, pictures?: {drop?: string[]}): Promise<boolean>;
    addPhotos(id: PlaceId, files: File[]): Promise<number>; // answers how many couldn't be read
    typeNote(id: PlaceId, text: string, saved: (text: string) => void): void;
    leaveNote(): void;
    close(): void;
  };
export type NearActions = Spotting & {
  nearNow(): Near; // as it is this moment
  move(part: Partial<Near>, refit?: boolean): void; // refit: bring near me into view on the map
  aim(on: boolean): void; // wait for a tap on the map, or stop waiting
};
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
export type NoteActions = Pick<UpdateActions, 'reload'> & {
  stopPicking(): void;
  checkIn(): void; // marks a visit today to the place you are at, and opens its card
};
export type HeaderActions = NoteActions & {openBackup(): void};
export type MapActions = {
  open(id: PlaceId): void;
  choose(among: PlaceId[]): void; // a tap could have meant any of these
  startAt(spot: Pick<Start, 'lat' | 'lng'>): void; // the tap that was waited for
  stopPicking(): void;
};
