// The files that hold visits: writing a backup or a spreadsheet, reading a backup, and working out what restoring one changes.
import {counted, countyIn, courthouse, secondBuilding, type CountyCode, type PlaceId} from './ids.ts';
import {isStamp, okDate} from './dates.ts';
import {fullAddress} from './directions.ts';
import {isOwnerId, isPhotoId, makeVisit, type Visits} from './visits.ts';
import {readZip} from './zip.ts';
import type {County, Photo, Visit} from './types.ts';
export type Codes = ReadonlyMap<CountyCode, County>;

/* ---------- writing ---------- */
// The counties with something to save: v is the visit, w is the second building.
export type Logged = {c: County; v: Visit | null; w: Visit | null};
export const countiesWithVisits = (counties: readonly County[], saved: Visits): Logged[] => counties.map(c => ({c, v: saved.get(courthouse(c.fips)) || null, w: saved.get(secondBuilding(c.fips)) || null})).filter(x => x.v || x.w);
export function csv(list: Logged[]): string {
  const cell = (x: unknown) => { let t = String(x ?? ''); if (/^[=+\-@]/.test(t)) t = ' ' + t; return /[",\r\n]|^ /.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const out: unknown[][] = [['County', 'Courthouse', 'Address', 'Date visited', 'Notes', 'Photos', 'Second building', 'Second building seen']];
  for (const {c, v, w} of list) out.push([c.county, c.main.name, fullAddress(c.main), v && v.d, v && v.n, v ? v.p.length : 0, c.also?.[0]?.name, w && w.d]);
  return '\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
export const photoFileName = (c: County, v: Visit, id: string) => `photos/${c.county.replace(/ /g, '-')}-${v.d}-${id}.jpg`;
export const backupEntry = ({c, v, w}: Logged, photos: {id: string; file: string}[]) => ({fips: c.fips, county: c.county, courthouse: c.main.name, address: fullAddress(c.main), visitedOn: v ? v.d : null, notes: v ? v.n : '', updatedAt: v ? v.at : '', photos,
  ...(c.also?.[0] ? {secondBuilding: {name: c.also[0].name, address: fullAddress(c.also[0]), seenOn: w ? w.d : null, updatedAt: w ? w.at : ''}} : {})});
export const FORMAT = 2;   // raise this whenever a backup holds something that older versions of the app would lose
export const backupText = (owner: string, visits: ReturnType<typeof backupEntry>[], madeAt: string) => JSON.stringify({from: 'Ohio courthouses', format: FORMAT, owner, madeAt, visits}, null, 2);

/* ---------- reading ---------- */
// Reads a backup from this app (ZIP with photos) or from the Claude version (JSON, no photos).
// Throws if it is neither, or a NewerFile if it comes from a later version of the app than this one.
export class NewerFile extends Error {}
type Raw<K extends string> = {[k in K]?: unknown};   // what a file says before it has been checked, so any of it could be missing or odd
type RawVisit = Raw<'fips' | 'visitedOn' | 'notes' | 'updatedAt' | 'photos' | 'photoIds'> & {secondBuilding?: Raw<'seenOn' | 'updatedAt'> | null};
export type BackupFile = {data: Raw<'format' | 'owner'> & {visits: (RawVisit | null)[]}; zip: Map<string, Uint8Array<ArrayBuffer>> | null; owner: string};
export function readBackup(bytes: ArrayBuffer): BackupFile {
  const zip = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength)).join() === '80,75' ? readZip(bytes) : null;
  const data = JSON.parse(new TextDecoder().decode(zip ? zip.get('visits.json') : bytes)); if (!data || !Array.isArray(data.visits)) throw new Error('not a backup');
  if (data.format !== undefined && !(data.format <= FORMAT)) throw new NewerFile('made by a newer version');
  return {data, zip, owner: isOwnerId(data.owner) ? data.owner : ''};
}

// The visits in a backup that make sense, for restore and merge alike. Each is {id, visit, photos, missing}:
// photos holds the pictures found in the file, and missing counts the ones it lists but doesn't hold.
const isJpeg = (b: Uint8Array) => b.length > 2 && b[0] === 0xff && b[1] === 0xd8, stamp = (s: unknown) => isStamp(s) ? s : '';
export type ReadVisit = {id: PlaceId; visit: Visit; photos: Photo[]; missing: number};
export function readVisits({data, zip}: Pick<BackupFile, 'data' | 'zip'>, by: Codes): ReadVisit[] {
  const out: ReadVisit[] = [];
  for (const x of data.visits) {
    const county = x && countyIn(x.fips, by); if (!county) continue;
    if (okDate(x.visitedOn)) {
      const photos: Photo[] = []; let missing = Array.isArray(x.photoIds) ? x.photoIds.length : 0;   // the Claude version lists photos it can't hold
      for (const p of Array.isArray(x.photos) ? x.photos as (Raw<'id' | 'file'> | null)[] : []) { const id = p?.id, b = isPhotoId(id) ? zip?.get(p?.file as string) : undefined; if (isPhotoId(id) && b && isJpeg(b)) photos.push({id, type: 'image/jpeg', data: b.slice().buffer}); else missing++; }
      out.push({id: courthouse(county.fips), visit: makeVisit(x.visitedOn, x.notes, photos.map(p => p.id), stamp(x.updatedAt)), photos, missing});
    }
    const two = x.secondBuilding; if (two && okDate(two.seenOn) && county.also) out.push({id: secondBuilding(county.fips), visit: makeVisit(two.seenOn, '', [], stamp(two.updatedAt)), photos: [], missing: 0});
  }
  return out;
}

/* ---------- restore ---------- */
// Decides what a backup changes on this phone. Nothing already here is lost: a visit in the file is used only
// if this phone doesn't have it, or if the file's copy is newer.
export type RestorePlan = {take: [PlaceId, Visit][]; photos: Photo[]; drop: string[]; added: number; newer: number; same: number; missing: number};   // take and photos are written, and drop is deleted
export function planRestore(backup: Pick<BackupFile, 'data' | 'zip'>, by: Codes, saved: Visits): RestorePlan {
  const plan: RestorePlan = {take: [], photos: [], drop: [], added: 0, newer: 0, same: 0, missing: 0};
  for (const {id, visit, photos, missing} of readVisits(backup, by)) {
    const old = saved.get(id), counts = counted(id); plan.missing += missing;
    if (old && !(visit.at > old.at)) { if (counts) plan.same++; continue; }
    if (old) plan.drop.push(...old.p.filter(p => !visit.p.includes(p)));
    if (counts) old ? plan.newer++ : plan.added++;
    plan.take.push([id, visit]); plan.photos.push(...photos);
  }
  return plan;
}
