// What the app keeps and passes around. Only shapes, so nothing in here runs.
import type {CountyCode, DriveId, FriendId, PlaceId, TripId} from './ids.ts';

/* ---------- what comes with the app ---------- */
export type Building = {
  name: string;
  street: string;
  city: string;
  zip: string;
  built?: string;
  use?: string;
  google?: string; // its ID in Google Maps
};
// the one that counts for the county, and its pin
export type MainBuilding = Building & {at: [number, number]};
// an area on the map. Nothing is visited here: that is its courthouse, which is a place
export type County = {
  fips: CountyCode;
  county: string;
  center: [number, number];
  rings: [number, number][][];
};
// a list of places to visit. entries.ts has them
export type ListId = string;
// what a presidential site says on its card. open: what to expect, without the hours
export type About = {president: string; text: string; open: string; web: string};
// Somewhere to visit. on: the lists it is on, and the first is the one that describes it.
// in, county: the county it is in, if it is in one. also: the second building of a courthouse
export type Site = {
  id: PlaceId;
  on: readonly ListId[];
  in?: CountyCode;
  county: string;
  town: string;
  main: MainBuilding;
  also?: Building[];
  about?: About;
};
export type Town = [name: string, lat: number, lng: number];
// from: the stop it starts at, or left out for the first one
type AnyTrip = {
  id: string;
  name: string;
  stops: [id: PlaceId, milesToNext: number, minutesToNext: number][];
  from?: PlaceId;
};
// its last stop leads back to the first. The pre-built ones
export type Loop = AnyTrip & {hours: [low: number, high: number]; days?: number; way?: undefined};
// its last stop leads on to the end. The custom ones
export type OneWay = AnyTrip & {way: Way};
export type Trip = Loop | OneWay;

/* ---------- from one place to another ---------- */
export type Point = readonly [lat: number, lng: number];
// where a road starts or ends. town: its name, or the closest one if it is only a spot
export type End = {lat: number; lng: number; town: string; spot: boolean};
export type Road = {line: readonly Point[]; miles: number; minutes: number};
// first: the drive to the first stop. line: along the roads, through every stop
export type Way = {
  from: End;
  to: End;
  first: [miles: number, minutes: number];
  line: readonly Point[];
};
// What the form for a custom trip says. miles: how far off the road a courthouse may be.
// unseen: the ones already visited are left out. road: null until it has been looked up
export type RouteForm = {
  from: End | null;
  to: End | null;
  miles: number;
  unseen: boolean;
  road: Road | null;
};

/* ---------- what the phone keeps ---------- */
// updatedAt: the moment of the last change
export type Visit = {visitedOn: string; notes: string; photoIds: string[]; updatedAt: string};
export type FriendVisit = Omit<Visit, 'updatedAt'>;
// the miles of one day
export type DayMiles = {day: string; miles: number; updatedAt: string};
export type Photo = {id: string; type: string; data: ArrayBuffer}; // data: the JPEG's bytes
// one visit's photo on its way into a backup. bytes: null if the phone has lost it
export type Picture = {id: string; bytes: Uint8Array<ArrayBuffer> | null};
// a place with something to save: v is the visit, w is the second building
export type Logged = {site: Site; v: Visit | null; w: Visit | null};
export type ToBackUp = Logged & {photos: Picture[]};
// what a file or the phone says before it has been checked, so any of it could be missing or odd
export type Unchecked<T> = {[k in keyof T]?: unknown};
// a friend's on the map. index.html has what each one looks like
export type Color = 'gold' | 'orange' | 'purple' | 'green' | 'pink';
// what their last file said. owner: the id in their backup files
export type Friend = {
  id: FriendId;
  name: string;
  color: Color;
  owner: string;
  mergedAt: string;
  visits: Record<PlaceId, FriendVisit>;
};
export type Start = {lat: number; lng: number; label: string; gps: boolean; setAt: string};
// where the phone is, and how many miles it can be off
export type Spotted = {lat: number; lng: number; within: number};
// how far, and from where. Kept while near me is off
export type Reach = {miles: number} & Partial<Start>;
export type Near = Reach & {on: boolean};
export type MapsApp = 'apple' | 'google' | 'waze';
// a copy, under someone's own name. already: stops visited earlier on the day it was saved
export type SavedTrip = Trip & {
  id: TripId;
  from: PlaceId;
  savedAt: string;
  updatedAt: string; // when it last changed on this phone, which is no use in a backup
  already: PlaceId[];
};
// id: any trip, pre-built, saved or custom. from: the stop it starts at
export type OpenTrip = {id: string; from: PlaceId};
export type SavedSettings = {
  // savedSettings.ts has them all
  list: ListId; // the one that is open, or Everything
  off: readonly ListId[]; // the ones that are switched off in Everything
  near: Near; // stays on this phone and out of backups, because it can say where someone is
  route: RouteForm; // the last one that was filled in. It stays here for the same reason
  custom: OneWay | null; // the last custom trip, until it is saved or another one is made
  trip: OpenTrip | null; // the trip that is open
  goal: 'mine' | 'all'; // whose visits count
  // who is shown beside you: one friend, nobody if it is only yours, or '' for all of them
  showFriend: FriendId | 'mine' | '';
  mapsApp: MapsApp; // which app Directions opens
  lastBackup: string; // the moment it is from
  tripsBackup: string; // the same, for the last one with the saved trips in it. Since 1.6.0
  me: string; // a random id that marks this phone's backups, so a friend's app knows whose they are
  // the moment a backup file last put a visit or the miles of a day here. Their own date stays as
  // old as the file says
  restored: Readonly<Record<PlaceId | DriveId, string>>;
  checkIn: boolean; // offer to check in, which means looking for the phone without a tap
};

/* ---------- what is on the screen ---------- */
// One at a time. Ohio and near are the whole map and the list below it. The ones after them are the
// trip screens. trips: they are listed, and none is chosen yet. route: the form for a custom one.
// choices: a few trips through new courthouses, to pick one from.
// made: it was just made with that form or picked there, so that is where back goes
// start: which list, asked the first time and after a tap on the title
export type Showing =
  | {what: 'start'}
  | {what: 'ohio'}
  | {what: 'near'}
  | {what: 'trips'}
  | {what: 'route'}
  | {what: 'choices'}
  | ({what: 'trip'; made?: 'route' | 'choices'} & OpenTrip);
// Only kept while the app is open. straight: minutes, without stopping. before: the trip they were
// looked for from, which is where back goes, or null if that was the form
export type Choices = {trips: readonly OneWay[]; straight: number; before: Trip | null};
// what the next tap on the map is for: where near me starts, or an end of a route
export type Picking = '' | 'near' | 'from' | 'to';

/* ---------- what every screen shares. state.ts holds it ---------- */
// The phone is out of storage, something else went wrong, or what it is about isn't on this phone
// any more
export type NotSaved = 'full' | 'failed' | 'gone';
// What a change answers: the phone has it, with what there is to say about it, or why it doesn't.
// The View files have the words
export type Saved<About = unknown> = ({ok: true} & About) | {ok: false; why: NotSaved};
// no map: the lists that come with the app didn't load. locked: the phone won't open its storage
// at: the visit that wasn't saved, or null when it is about something else
export type Trouble = {why: NotSaved | 'no map' | 'locked'; at: PlaceId | null};
export type Visits = ReadonlyMap<PlaceId, Visit>;
export type Sites = ReadonlyMap<PlaceId, Site>;
// the place you are at, and the moment the phone said so
export type Here = {id: PlaceId; at: number};
// n is new every time, so opening the same place again starts its card over. had: your visits when
// it was opened, so the card can tell which badges are new
export type Open = {id: PlaceId; from: 'list' | 'map'; n: number; had: Visits};
export type State = Readonly<
  Pick<
    SavedSettings,
    | 'list'
    | 'off'
    | 'goal'
    | 'showFriend'
    | 'mapsApp'
    | 'lastBackup'
    | 'tripsBackup'
    | 'me'
    | 'restored'
    | 'route'
    | 'custom'
    | 'checkIn'
  > & {
    counties: readonly County[]; // only for the map
    sites: readonly Site[]; // everywhere there is to visit, on every list
    byId: Sites;
    towns: readonly Town[];
    trips: readonly Trip[]; // these come with the app
    visits: Visits; // yours
    friends: ReadonlyMap<FriendId, Friend>;
    savedTrips: ReadonlyMap<TripId, SavedTrip>;
    drives: ReadonlyMap<string, DayMiles>; // by the day
    ready: boolean; // the visits have loaded
    trouble: Trouble | null; // why the last save didn't work
    open: Open | null; // the place whose card is open
    adding: ReadonlyMap<PlaceId, number>; // photos on their way in
    // all of Ohio, near me, or one of the trip screens. One value, so two can't be on together
    showing: Showing;
    choices: Choices | null; // the last ones there were to pick from
    near: Reach; // near me's distance and starting point, also while it is off
    picking: Picking; // waiting for a tap on the map
    fit: number; // goes up each time the map should bring what is showing into view
    update: boolean; // a new version of the app is ready
    here: Here | null; // never written down
  }
>;
// what several parts of the screen ask for before they do anything: a note that is still being
// typed is saved
export type Typing = {finishTyping(): void};
