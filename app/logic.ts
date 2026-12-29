// The app's rules: no screen, storage or phone in here, so tests/unit can check each one directly.
import {counted, countyIn, courthouse, placesIn, secondBuilding, type CountyCode, type PlaceId} from './ids.ts';
import {OHIO} from './ohio.ts';
import {readZip} from './zip.ts';
import type {Building, County, Friend, Near, Photo, Town, Visit} from './types.ts';
type Codes = ReadonlyMap<CountyCode, County>;
type Visits = ReadonlyMap<PlaceId, Visit>;

/* ---------- dates ---------- */
const pad = (n: number) => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parts = (s: string) => s.split('-').map(Number) as [number, number, number];
export const nice = (s: string) => { const [y, m, d] = parts(s); return new Date(y, m - 1, d).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'}); };
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso); if (isNaN(+d)) return '';
  const t = d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
  return (d.toDateString() === now.toDateString() ? 'today' : d.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})) + ' at ' + t;
}
export const isStamp = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\dT/.test(s) && !isNaN(Date.parse(s));
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const real = (s: string) => { const [y, m, d] = parts(s), t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };   // no month 13 or 30 February
export const okDate = (d: unknown): d is string => isDate(d) && real(d) && d >= '1900-01-01' && d <= today();

/* ---------- courthouses ---------- */
export const full = (b: Building) => `${b.street}, ${b.city}, OH ${b.zip}`;
export const about = (b: Building) => [b.built && 'Built ' + b.built, b.use].filter(Boolean).join('. ') + '.';
// Which maps app Directions opens.
export const APPS = {apple: 'https://maps.apple.com/?daddr=', google: 'https://www.google.com/maps/dir/?api=1&destination=', waze: 'https://waze.com/ul?navigate=yes&q='};
export type MapsApp = keyof typeof APPS;
export const isMapsApp = (x: unknown): x is MapsApp => typeof x === 'string' && Object.hasOwn(APPS, x);
export const route = (app: MapsApp, b: Building) => APPS[app] + encodeURIComponent(full(b));

/* ---------- visits ---------- */
export const isPic = (x: unknown): x is string => typeof x === 'string' && /^[\w-]{6,80}$/.test(x);
export const isId = (x: unknown): x is string => typeof x === 'string' && /^u-[0-9a-f]{16}$/.test(x);
export const random = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
export const newId = () => 'p-' + Date.now().toString(36) + '-' + random(6);
export const rec = (d: string, n?: unknown, p?: unknown, at?: unknown): Visit => ({d, n: typeof n === 'string' ? n.slice(0, 5000) : '', p: Array.isArray(p) ? p.filter(isPic) : [], at: typeof at === 'string' ? at : ''});
export const row = (id: PlaceId, v: Visit) => ({id, visitedOn: v.d, notes: v.n, photoIds: v.p, updatedAt: v.at});
export const notKept = (saved: Visits, lastBackup: string) => [...saved.values()].filter(v => v.at > lastBackup).length;

/* ---------- near me ---------- */
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;
export const nearOhio = <T extends {lat?: unknown; lng?: unknown}>(v: T): v is T & {lat: number; lng: number} => num(v.lat, ...OHIO.lat) && num(v.lng, ...OHIO.lng);
export function clean(saved: unknown): Near | null {   // a saved starting point, with anything odd put right
  if (!saved || typeof saved !== 'object') return null;
  const v: {[K in keyof Near]?: unknown} = saved, o: Near = {on: v.on === true, miles: num(v.miles, 1, 300) ? Math.round(v.miles) : 50};
  if (nearOhio(v)) Object.assign(o, {lat: v.lat, lng: v.lng, label: typeof v.label === 'string' && v.label ? v.label.slice(0, 80) : 'your spot', gps: v.gps === true, setAt: isStamp(v.setAt) ? v.setAt : ''});
  return o;
}
export function gap(a: number, b: number, c: number, d: number): number {   // straight-line miles between two points
  const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 7917.6 * Math.asin(Math.sqrt(h));
}
export const far = (n: number) => n < 1 ? 'Less than a mile' : Math.round(n) === 1 ? '1 mile' : Math.round(n) + ' miles';
export const mi = (n: number) => n < 1 ? 'Under 1 mi' : Math.round(n) + ' mi';
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const nearest = (towns: readonly Town[], lat: number, lng: number) => towns.reduce<[name: string, away: number]>((b, t) => { const d = gap(lat, lng, t[1], t[2]); return d < b[1] ? [t[0], d] : b; }, ['', 1e9])[0];
const plain = (s: string) => s.toLowerCase().trim().replace(/^saint\b/, 'st').replace(/^(mt|ft)\b/, m => m === 'mt' ? 'mount' : 'fort').replace(/,?\s*(oh|ohio)$/, '').replace(/[^a-z]/g, '');
export function findTowns(towns: readonly Town[], text: string): Town[] | null {   // the five best matches, or null when there is nothing to look for
  const q = plain(text), at0 = (t: Town) => +plain(t[0]).startsWith(q);
  return q ? towns.filter(t => plain(t[0]).includes(q)).sort((a, b) => at0(b) - at0(a) || a[0].length - b[0].length).slice(0, 5) : null;
}

/* ---------- spreadsheet and backup ---------- */
// The counties with something to save: v is the visit, w is the second building.
export type Logged = {c: County; v: Visit | null; w: Visit | null};
export const logged = (counties: readonly County[], saved: Visits): Logged[] => counties.map(c => ({c, v: saved.get(courthouse(c.fips)) || null, w: saved.get(secondBuilding(c.fips)) || null})).filter(x => x.v || x.w);
export function csv(list: Logged[]): string {
  const cell = (x: unknown) => { let t = String(x ?? ''); if (/^[=+\-@]/.test(t)) t = ' ' + t; return /[",\r\n]|^ /.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const out: unknown[][] = [['County', 'Courthouse', 'Address', 'Date visited', 'Notes', 'Photos', 'Second building', 'Second building seen']];
  for (const {c, v, w} of list) out.push([c.county, c.main.name, full(c.main), v && v.d, v && v.n, v ? v.p.length : 0, c.also?.[0]?.name, w && w.d]);
  return '\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
export const photoFile = (c: County, v: Visit, id: string) => `photos/${c.county.replace(/ /g, '-')}-${v.d}-${id}.jpg`;
export const entry = ({c, v, w}: Logged, photos: {id: string; file: string}[]) => ({fips: c.fips, county: c.county, courthouse: c.main.name, address: full(c.main), visitedOn: v ? v.d : null, notes: v ? v.n : '', updatedAt: v ? v.at : '', photos,
  ...(c.also?.[0] ? {secondBuilding: {name: c.also[0].name, address: full(c.also[0]), seenOn: w ? w.d : null, updatedAt: w ? w.at : ''}} : {})});
export const FORMAT = 2;   // raise this whenever a backup holds something that older versions of the app would lose
export const backupText = (owner: string, visits: ReturnType<typeof entry>[], madeAt: string) => JSON.stringify({from: 'Ohio courthouses', format: FORMAT, owner, madeAt, visits}, null, 2);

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
  return {data, zip, owner: isId(data.owner) ? data.owner : ''};
}
export const unreadable = (name: string, e: unknown) => (e instanceof NewerFile ? `“${name}” was made by a newer version of this app. Close the app and open it again to update it, then try the file again.` : `“${name}” isn't a backup this app can read.`) + ' Nothing was changed.';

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
      for (const p of Array.isArray(x.photos) ? x.photos as (Raw<'id' | 'file'> | null)[] : []) { const id = p?.id, b = isPic(id) ? zip?.get(p?.file as string) : undefined; if (isPic(id) && b && isJpeg(b)) photos.push({id, type: 'image/jpeg', data: b.slice().buffer}); else missing++; }
      out.push({id: courthouse(county.fips), visit: rec(x.visitedOn, x.notes, photos.map(p => p.id), stamp(x.updatedAt)), photos, missing});
    }
    const two = x.secondBuilding; if (two && okDate(two.seenOn) && county.also) out.push({id: secondBuilding(county.fips), visit: rec(two.seenOn, '', [], stamp(two.updatedAt)), photos: [], missing: 0});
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
export function restoredText({added, newer, same, missing}: Pick<RestorePlan, 'added' | 'newer' | 'same' | 'missing'>): string {
  const many = (n: number, w: string) => `${n} ${n === 1 ? 'visit' : 'visits'} ${w}`;
  return [added && many(added, 'added'), newer && many(newer, 'updated'), same && many(same, 'already here')].filter(Boolean).join(', ').replace(/^$/, 'No visits in that file').concat('.')
    + (missing ? ` ${missing === 1 ? '1 photo wasn’t' : missing + ' photos weren’t'} in the file, so add ${missing === 1 ? 'it' : 'them'} again.` : '');
}

/* ---------- friends ---------- */
export const joined = (a: readonly string[]) => a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : `${a[0]} and ${a.length - 1} others`;
export const tidyName = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, 40);
export const mains = (visits: Readonly<Record<PlaceId, unknown>>) => placesIn(visits).filter(counted);
// Reads a friend's file into a list of its own. Their photos get the friend's id in front, so they can't replace yours.
export function planMerge(backup: Pick<BackupFile, 'data' | 'zip'>, by: Codes, id: string) {
  const plan: {visits: Friend['visits']; photos: Photo[]; missing: number} = {visits: {}, photos: [], missing: 0};
  for (const x of readVisits(backup, by)) {
    const fits = x.photos.filter(p => p.id.length < 60), photos = fits.map(p => ({...p, id: id + '-' + p.id}));   // both ids together have to stay a valid id
    plan.visits[x.id] = {visitedOn: x.visit.d, notes: x.visit.n, photoIds: photos.map(p => p.id)};
    plan.photos.push(...photos); plan.missing += x.missing + x.photos.length - fits.length;
  }
  return plan;
}
// The photos in a friend's last file that their new file no longer has.
export const oldPhotos = (old: Pick<Friend, 'visits'> | undefined, photos: readonly {id: string}[]) => { const have = new Set(photos.map(x => x.id)); return old ? Object.values(old.visits).flatMap(v => v.photoIds).filter(x => !have.has(x)) : []; };
export function mergedText(name: string, old: Pick<Friend, 'visits'> | undefined, visits: Friend['visits'], missing: number): string {
  const n = mains(visits).length, added = old ? mains(visits).filter(f => !old.visits[f]).length : n, left = old ? mains(old.visits).filter(f => !visits[f]).length : 0;
  return `Merged ${name}'s file: ${n === 1 ? '1 visit' : n + ' visits'}` + (old ? `, ${added} new` + (left ? `, ${left} removed` : '') : '') + '.' + (missing ? ` ${missing === 1 ? '1 photo was' : missing + ' photos were'} missing from it.` : '');
}
