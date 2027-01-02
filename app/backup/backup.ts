// Reading a backup, whatever its age: open it, bring what it says up to the newest format, and
// check that once. backupKinds.ts lists every kind there is, and this file knows only the newest.
import {isOwnerId, isPhotoId, placeIn, secondBuilding, type PlaceId} from '../shared/ids.ts';
import {isStamp, okDate} from '../shared/dates.ts';
import {makeVisit} from '../places/visits.ts';
import {FORMAT, upToDate, type Entry} from './backupKinds.ts';
import {cleanSavedTrips} from '../trips/savedTrips.ts';
import {cleanDrives} from '../trips/drives.ts';
import type {DayMiles, Photo, SavedTrip, Site, Sites, Unchecked, Visit} from '../shared/types.ts';
import {readZip} from './zip.ts';

/* ---------- opening it ---------- */
// Throws if it isn't a backup, or a NewerFile if it comes from a later version of the app than
// this one.
export class NewerFile extends Error {}
export type BackupFile = {
  data: {
    format?: unknown;
    owner?: unknown;
    visits: (object | null)[];
    trips?: unknown;
    drives?: unknown;
  };
  zip: Map<string, Uint8Array<ArrayBuffer>> | null; // null: a text file, which holds no photos
  owner: string;
};
export function readBackup(bytes: ArrayBuffer): BackupFile {
  const zip =
    new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength)).join() === '80,75'
      ? readZip(bytes)
      : null;
  const data = JSON.parse(new TextDecoder().decode(zip ? zip.get('visits.json') : bytes));
  if (!data || !Array.isArray(data.visits)) throw new Error('not a backup');
  if (data.format !== undefined && !(data.format <= FORMAT))
    throw new NewerFile('made by a newer version');
  return {data, zip, owner: isOwnerId(data.owner) ? data.owner : ''};
}

/* ---------- checking what it says ---------- */
const isJpeg = (b: Uint8Array) => b.length > 2 && b[0] === 0xff && b[1] === 0xd8;
// null if the phone has lost it. A damaged one is as good as gone, because nothing can show it
export function pictureIn(photo: Photo | undefined): Uint8Array<ArrayBuffer> | null {
  const b = photo && new Uint8Array(photo.data);
  return b && isJpeg(b) ? b : null;
}
const stamp = (s: unknown) => (isStamp(s) ? s : '');
// listed has every photo a visit names, photos the pictures found in the file, and missing counts
// the ones it doesn't hold
export type ReadVisit = {
  id: PlaceId;
  visit: Visit;
  listed: string[];
  photos: Photo[];
  missing: number;
};
type Zip = BackupFile['zip'];
type Said = Unchecked<Entry>;

// each one as the newest format says it
function allSaid({format, visits}: BackupFile['data']): Said[] {
  const from = typeof format === 'number' ? format : FORMAT;
  return visits.map(raw => (raw ? upToDate(raw, from) : {}));
}
// How many are to a place this version doesn't have. A later one may have more places, and then
// whoever opens its file has to hear what was left out
export const strangers = ({data}: Pick<BackupFile, 'data'>, by: Sites): number =>
  allSaid(data).filter(
    ({place, visitedOn}) =>
      typeof place === 'string' && !!place && okDate(visitedOn) && !placeIn(place, by),
  ).length;
// The visits in a backup that make sense, for restore and merge alike.
export function readVisits({data, zip}: Pick<BackupFile, 'data' | 'zip'>, by: Sites): ReadVisit[] {
  return allSaid(data).flatMap(said => {
    const site = placeIn(said.place, by);
    return site ? [...mainVisit(said, site, zip), ...secondVisit(said, site)] : [];
  });
}
function mainVisit(said: Said, {id}: Site, zip: Zip): ReadVisit[] {
  if (!okDate(said.visitedOn)) return [];
  const named = readPhotos(said.photos, zip);
  const visit = makeVisit(said.visitedOn, {
    notes: said.notes,
    photoIds: named.photos.map(p => p.id),
    updatedAt: stamp(said.updatedAt),
  });
  return [{id, visit, ...named}];
}
function secondVisit(said: Said, {id, also}: Site): ReadVisit[] {
  const two = said.secondBuilding as Unchecked<NonNullable<Entry['secondBuilding']>> | null;
  if (!two || !okDate(two.seenOn) || !also) return [];
  const visit = makeVisit(two.seenOn, {updatedAt: stamp(two.updatedAt)});
  return [{id: secondBuilding(id), visit, listed: [], photos: [], missing: 0}];
}
function readPhotos(said: unknown, zip: Zip): Pick<ReadVisit, 'listed' | 'photos' | 'missing'> {
  const named = (Array.isArray(said) ? said : []) as (Unchecked<Entry['photos'][number]> | null)[];
  const listed: string[] = [];
  const photos: Photo[] = [];
  for (const p of named) {
    const id = p?.id;
    if (!isPhotoId(id)) continue;
    listed.push(id);
    const picture = zip?.get(p?.file as string);
    if (picture && isJpeg(picture))
      photos.push({id, type: 'image/jpeg', data: picture.slice().buffer});
  }
  return {listed, photos, missing: named.length - photos.length};
}

// The saved trips in a backup that make sense, for restore. A friend's stay theirs. There are none
// before format 3.
export const readTrips = ({data: {trips}}: Pick<BackupFile, 'data'>, by: Sites): SavedTrip[] => [
  ...cleanSavedTrips(Array.isArray(trips) ? trips : [], by).values(),
];

// The miles in a backup, for restore. There are none before format 4.
export const readDrives = ({data: {drives}}: Pick<BackupFile, 'data'>): DayMiles[] => [
  ...cleanDrives(Array.isArray(drives) ? drives : []).values(),
];

// The same visit on a phone that already has some of its photos. One that is missing from the file
// was lost on the phone that made it, not deleted, so the one that is here stays.
export function withOwn(read: ReadVisit, isHere: (photo: string) => boolean): ReadVisit {
  const own = read.listed.filter(id => !read.visit.photoIds.includes(id) && isHere(id));
  const photoIds = read.listed.filter(id => read.visit.photoIds.includes(id) || own.includes(id));
  return {...read, visit: {...read.visit, photoIds}, missing: read.missing - own.length};
}
