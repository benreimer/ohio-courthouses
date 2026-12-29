// The two kinds of ID. On the phone and in a backup both are plain text. Here each has a type of its own, so passing one for the other stops the build.
// A county's main courthouse goes by the county's code, such as 39041, and a second building by the code with -2. Only this file knows that.
// Saved visits and backups hold these IDs, so what they look like can't change.
declare const kind: unique symbol;
export type CountyCode = string & {readonly [kind]: 'county'};   // a county, such as 39041
export type PlaceId = string & {readonly [kind]: 'place'};       // somewhere to visit
const SECOND = '-2';

export const courthouse = (county: CountyCode) => county as string as PlaceId;
export const secondBuilding = (county: CountyCode) => county + SECOND as PlaceId;
export const counted = (place: PlaceId) => !place.endsWith(SECOND);   // second buildings aren't

/* ---------- from a file or the phone, where it could be anything ---------- */
export const countyIn = <C>(code: unknown, by: ReadonlyMap<CountyCode, C>): C | undefined => by.get(code as CountyCode);   // undefined if there is no such county
export const known = (id: unknown, by: ReadonlyMap<CountyCode, unknown>): id is PlaceId => typeof id === 'string' && by.has((id.endsWith(SECOND) ? id.slice(0, -SECOND.length) : id) as CountyCode);
export const placesIn = (visits: Readonly<Record<PlaceId, unknown>>) => Object.keys(visits) as PlaceId[];
