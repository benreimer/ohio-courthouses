// What the app keeps and passes around. Only shapes, so nothing in here runs.
import type {CountyCode, FriendId, PlaceId, TripId} from './ids.ts';

/* ---------- what comes with the app ---------- */
export type Building = {name: string; street: string; city: string; zip: string; built?: string; use?: string; at: [number, number]};
export type County = {fips: CountyCode; county: string; seat: string; center: [number, number]; rings: [number, number][][]; main: Building; also?: Building[]};
export type Town = [name: string, lat: number, lng: number];
export type Trip = {id: string; name: string; hours: [low: number, high: number]; days?: number; stops: [id: CountyCode, milesToNext: number, minutesToNext: number][]; from?: CountyCode};   // a loop, so the last stop leads back to the first. from: the stop it starts at, or left out for the first one

/* ---------- what the phone keeps ---------- */
export type Visit = {d: string; n: string; p: string[]; at: string};   // date, notes, photo ids, last change
export type Photo = {id: string; type: string; data: ArrayBuffer};     // data: the JPEG's bytes
export type Friend = {id: FriendId; name: string; owner: string; mergedAt: string; visits: Record<PlaceId, {visitedOn: string; notes: string; photoIds: string[]}>};   // what their last file said. owner: the id in their backup files
export type Start = {lat: number; lng: number; label: string; gps: boolean; setAt: string};
export type Reach = {miles: number} & Partial<Start>;    // how far, and from where. Kept while near me is off
export type Near = Reach & {on: boolean};
export type MapsApp = 'apple' | 'google' | 'waze';
export type SavedTrip = Trip & {id: TripId; from: CountyCode; savedAt: string; already: CountyCode[]};   // a copy, under someone's own name. already: stops visited earlier on the day it was saved
export type OpenTrip = {id: string; from: CountyCode};   // id: a pre-built trip or a saved one. from: the stop it starts at
export type SavedSettings = {        // savedSettings.ts has the list
  near: Near;                   // stays on this phone and out of backups, because it can say where someone is
  trip: OpenTrip | null;        // the trip that is open
  goal: 'mine' | 'all';         // whose visits count
  mapsApp: MapsApp;             // which app Directions opens
  lastBackup: string;           // the moment it is from
  me: string;                   // a random id that marks this phone's backups, so a friend's app knows whose they are
};

/* ---------- what the list and the map are showing ---------- */
export type Showing = {what: 'ohio'} | {what: 'near'} | {what: 'trips'} | {what: 'trip'} & OpenTrip;   // one at a time. trips: they are listed, and none is chosen yet

/* ---------- what every screen shares. state.ts holds it ---------- */
export type Visits = ReadonlyMap<PlaceId, Visit>;
export type Codes = ReadonlyMap<CountyCode, County>;
export type Open = {id: CountyCode; from: 'list' | 'map'; n: number};   // n is new every time, so opening the same county again starts its card over
export type State = Readonly<Pick<SavedSettings, 'goal' | 'mapsApp' | 'lastBackup' | 'me'> & {
  counties: readonly County[]; byCode: Codes; towns: readonly Town[]; trips: readonly Trip[];   // these come with the app
  visits: Visits;                         // yours
  friends: ReadonlyMap<FriendId, Friend>;
  savedTrips: ReadonlyMap<TripId, SavedTrip>;
  ready: boolean;                         // the visits have loaded
  trouble: string;                        // why the last save didn't work
  open: Open | null;                      // the county whose card is open
  adding: ReadonlyMap<PlaceId, number>;   // photos on their way in
  showing: Showing;                       // all of Ohio, near me, or a trip. One value, so two of them can't be on together
  near: Reach;                            // near me's distance and starting point, also while it is off
  picking: boolean;                       // waiting for a tap on the map, which will be the starting point
  fit: number;                            // goes up each time the map should bring what is showing into view
  update: boolean;                        // a new version of the app is ready
}>;
