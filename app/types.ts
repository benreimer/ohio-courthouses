// What the app keeps and passes around. Only shapes, so nothing in here runs.
import type {CountyCode, PlaceId} from './ids.ts';

/* ---------- what comes with the app ---------- */
export type Building = {name: string; street: string; city: string; zip: string; built?: string; use?: string; at: [number, number]};
export type County = {fips: CountyCode; county: string; seat: string; center: [number, number]; rings: [number, number][][]; main: Building; also?: Building[]};
export type Town = [name: string, lat: number, lng: number];
export type Trip = {id: string; name: string; hours: [low: number, high: number]; days?: number; stops: [id: CountyCode, milesToNext: number, minutesToNext: number][]};   // a loop, so the last stop leads back to the first

/* ---------- what the phone keeps ---------- */
export type Visit = {d: string; n: string; p: string[]; at: string};   // date, notes, photo ids, last change
export type Photo = {id: string; type: string; data: ArrayBuffer};     // data: the JPEG's bytes
export type Friend = {id: string; name: string; owner: string; mergedAt: string; visits: Record<PlaceId, {visitedOn: string; notes: string; photoIds: string[]}>};   // what their last file said. owner: the id in their backup files
export type Start = {lat: number; lng: number; label: string; gps: boolean; setAt: string};
export type Reach = {miles: number} & Partial<Start>;    // how far, and from where. Kept while near me is off
export type Near = Reach & {on: boolean};
export type OpenTrip = {id: string; from: CountyCode};   // from: the stop it starts at

/* ---------- what the list and the map are showing ---------- */
export type Showing = {what: 'ohio'} | {what: 'near'} | {what: 'trips'} | {what: 'trip'} & OpenTrip;   // one at a time. trips: they are listed, and none is chosen yet
