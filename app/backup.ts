// The files that hold visits: writing a backup or a spreadsheet, reading a backup, and working
// out what restoring one changes.
import {
  counted,
  countyIn,
  courthouse,
  isOwnerId,
  isPhotoId,
  secondBuilding,
  type PlaceId,
} from './ids.ts';
import {isStamp, okDate} from './dates.ts';
import {fullAddress} from './directions.ts';
import {makeVisit, type RawVisit} from './visits.ts';
import type {Codes, County, Photo, Visit, Visits} from './types.ts';
import {readZip} from './zip.ts';

/* ---------- writing ---------- */
// The counties with something to save: v is the visit, w is the second building.
export type Logged = {c: County; v: Visit | null; w: Visit | null};
export const countiesWithVisits = (counties: readonly County[], saved: Visits): Logged[] =>
  counties
    .map(c => ({
      c,
      v: saved.get(courthouse(c.fips)) || null,
      w: saved.get(secondBuilding(c.fips)) || null,
    }))
    .filter(x => x.v || x.w);
export function csv(list: Logged[]): string {
  const cell = (x: unknown) => {
    let t = String(x ?? '');
    if (/^[=+\-@]/.test(t)) t = ' ' + t;
    return /[",\r\n]|^ /.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const out: unknown[][] = [
    [
      'County',
      'Courthouse',
      'Address',
      'Date visited',
      'Notes',
      'Photos',
      'Second building',
      'Second building seen',
    ],
  ];
  for (const {c, v, w} of list)
    out.push([
      c.county,
      c.main.name,
      fullAddress(c.main),
      v && v.visitedOn,
      v && v.notes,
      v ? v.photoIds.length : 0,
      c.also?.[0]?.name,
      w && w.visitedOn,
    ]);
  return '\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
export const photoFileName = (c: County, v: Visit, id: string) =>
  `photos/${c.county.replace(/ /g, '-')}-${v.visitedOn}-${id}.jpg`;
// only the second building was seen
const NO_VISIT = {visitedOn: null, notes: '', updatedAt: ''};
// Everything a visit says goes in, with the photos' file names in place of their ids.
const said = ({photoIds, ...rest}: Visit) => rest;
// A photo the phone has lost is named without a file, so another phone can tell that from one
// that was deleted.
export const backupEntry = ({c, v, w}: Logged, photos: {id: string; file?: string}[]) => ({
  fips: c.fips,
  county: c.county,
  courthouse: c.main.name,
  address: fullAddress(c.main),
  ...(v ? said(v) : NO_VISIT),
  photos,
  ...(c.also?.[0]
    ? {
        secondBuilding: {
          name: c.also[0].name,
          address: fullAddress(c.also[0]),
          seenOn: w ? w.visitedOn : null,
          updatedAt: w ? w.updatedAt : '',
        },
      }
    : {}),
});
// raise this whenever a backup holds something that older versions of the app would lose
export const FORMAT = 2;
export const backupText = (
  owner: string,
  visits: ReturnType<typeof backupEntry>[],
  madeAt: string,
) => JSON.stringify({from: 'Ohio courthouses', format: FORMAT, owner, madeAt, visits}, null, 2);

/* ---------- reading ---------- */
// Reads a backup from this app (ZIP with photos) or from the Claude version (JSON, no photos).
// Throws if it is neither, or a NewerFile if it comes from a later
// version of the app than this one.
export class NewerFile extends Error {}
// what a file says before it has been checked, so any of it could be missing or odd
type Raw<K extends string> = {[k in K]?: unknown};
type RawEntry = RawVisit &
  Raw<'fips' | 'photos'> & {secondBuilding?: Raw<'seenOn' | 'updatedAt'> | null};
export type BackupFile = {
  data: Raw<'format' | 'owner'> & {visits: (RawEntry | null)[]};
  zip: Map<string, Uint8Array<ArrayBuffer>> | null;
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

// The visits in a backup that make sense, for restore and merge alike. listed has every photo it
// names, photos the pictures found in the file, and missing counts the ones it doesn't hold.
const isJpeg = (b: Uint8Array) => b.length > 2 && b[0] === 0xff && b[1] === 0xd8;
// null if the phone has lost it. A damaged one is as good as gone, because nothing can show it
export function pictureIn(photo: Photo | undefined): Uint8Array<ArrayBuffer> | null {
  const b = photo && new Uint8Array(photo.data);
  return b && isJpeg(b) ? b : null;
}
const stamp = (s: unknown) => (isStamp(s) ? s : '');
export type ReadVisit = {
  id: PlaceId;
  visit: Visit;
  listed: string[];
  photos: Photo[];
  missing: number;
};
export function readVisits({data, zip}: Pick<BackupFile, 'data' | 'zip'>, by: Codes): ReadVisit[] {
  const out: ReadVisit[] = [];
  for (const x of data.visits) {
    const county = x && countyIn(x.fips, by);
    if (!county) continue;
    if (okDate(x.visitedOn)) {
      const listed: string[] = [];
      const photos: Photo[] = [];
      // the Claude version lists photos it can't hold
      let missing = Array.isArray(x.photoIds) ? x.photoIds.length : 0;
      for (const p of Array.isArray(x.photos) ? (x.photos as (Raw<'id' | 'file'> | null)[]) : []) {
        const id = p?.id;
        if (isPhotoId(id)) listed.push(id);
        const b = isPhotoId(id) ? zip?.get(p?.file as string) : undefined;
        if (isPhotoId(id) && b && isJpeg(b))
          photos.push({id, type: 'image/jpeg', data: b.slice().buffer});
        else missing++;
      }
      out.push({
        id: courthouse(county.fips),
        visit: makeVisit(x.visitedOn, {
          ...x,
          photoIds: photos.map(p => p.id),
          updatedAt: stamp(x.updatedAt),
        }),
        listed,
        photos,
        missing,
      });
    }
    const two = x.secondBuilding;
    if (two && okDate(two.seenOn) && county.also)
      out.push({
        id: secondBuilding(county.fips),
        visit: makeVisit(two.seenOn, {updatedAt: stamp(two.updatedAt)}),
        listed: [],
        photos: [],
        missing: 0,
      });
  }
  return out;
}

// The same visit on a phone that already has some of its photos. One that is missing from the file
// was lost on the phone that made it, not deleted, so the one that is here stays.
export function withOwn(read: ReadVisit, isHere: (photo: string) => boolean): ReadVisit {
  const own = read.listed.filter(id => !read.visit.photoIds.includes(id) && isHere(id));
  const photoIds = read.listed.filter(id => read.visit.photoIds.includes(id) || own.includes(id));
  return {...read, visit: {...read.visit, photoIds}, missing: read.missing - own.length};
}

/* ---------- restore ---------- */
// Decides what a backup changes on this phone. Nothing already here is lost: a visit in the file is
// used only if this phone doesn't have it, or if the file's copy is newer.
// take and photos are written, and drop is deleted. spare: photos of visits that stay as they are.
// They are only needed if the phone has lost its own
export type RestorePlan = {
  take: [PlaceId, Visit][];
  photos: Photo[];
  drop: string[];
  spare: {id: PlaceId; photo: Photo}[];
  added: number;
  newer: number;
  same: number;
  missing: number;
};
export function planRestore(
  backup: Pick<BackupFile, 'data' | 'zip'>,
  by: Codes,
  saved: Visits,
): RestorePlan {
  const plan: RestorePlan = {
    take: [],
    photos: [],
    drop: [],
    spare: [],
    added: 0,
    newer: 0,
    same: 0,
    missing: 0,
  };
  for (const read of readVisits(backup, by)) {
    const {id, photos} = read;
    const old = saved.get(id);
    const {visit, missing} = withOwn(read, p => !!old?.photoIds.includes(p));
    const counts = counted(id);
    plan.missing += missing;
    if (old && !(visit.updatedAt > old.updatedAt)) {
      if (counts) plan.same++;
      for (const photo of photos) if (old.photoIds.includes(photo.id)) plan.spare.push({id, photo});
      continue;
    }
    if (old) plan.drop.push(...old.photoIds.filter(p => !visit.photoIds.includes(p)));
    if (counts && old) plan.newer++;
    else if (counts) plan.added++;
    plan.take.push([id, visit]);
    plan.photos.push(...photos);
  }
  return plan;
}
