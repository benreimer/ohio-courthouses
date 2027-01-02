// Every kind of ID. On the phone and in a backup they are all plain text. Here counties, places and
// friends each have a type of their own, so passing one for another stops the build.
// A courthouse goes by the code of its county, such as 39041, and a second building by the ID of
// its place with -2. Only this file knows that.
// Saved visits and backups hold these IDs, so what they look like can't change.
declare const kind: unique symbol;
export type CountyCode = string & {readonly [kind]: 'county'}; // a county, such as 39041
export type PlaceId = string & {readonly [kind]: 'place'}; // somewhere to visit
export type FriendId = string & {readonly [kind]: 'friend'}; // a friend, whatever their name is now
// a trip someone has saved. The ones that come with the app go by names such as oh-loop-central
export type TripId = string & {readonly [kind]: 'trip'};
// the miles of a day, which the phone keeps beside the settings
export type DriveId = string & {readonly [kind]: 'drive'};
const SECOND = '-2';

export const courthouse = (county: CountyCode) => county as string as PlaceId;
export const secondBuilding = (place: PlaceId) => (place + SECOND) as PlaceId;
export const counted = (place: PlaceId) => !place.endsWith(SECOND); // second buildings aren't

/* ---------- from a file or the phone, where it could be anything ---------- */
// undefined if there is no such place
export const placeIn = <P>(id: unknown, by: ReadonlyMap<PlaceId, P>): P | undefined =>
  by.get(id as PlaceId);
// a place, or its second building
export const known = (id: unknown, by: ReadonlyMap<PlaceId, unknown>): id is PlaceId =>
  typeof id === 'string' &&
  by.has((id.endsWith(SECOND) ? id.slice(0, -SECOND.length) : id) as PlaceId);
export const placesIn = (visits: Readonly<Record<PlaceId, unknown>>) =>
  Object.keys(visits) as PlaceId[];

/* ---------- photos, people, friends, saved trips and miles ---------- */
// made at random, so two phones never make the same one
export const randomHex = (n: number) =>
  [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
export const newPhotoId = () => 'p-' + Date.now().toString(36) + '-' + randomHex(6);
export const isPhotoId = (x: unknown): x is string =>
  typeof x === 'string' && /^[\w-]{6,80}$/.test(x);
export const newOwnerId = () => 'u-' + randomHex(8); // marks this phone's backups
export const isOwnerId = (x: unknown): x is string =>
  typeof x === 'string' && /^u-[0-9a-f]{16}$/.test(x);
export const newFriendId = () => ('f-' + randomHex(4)) as FriendId;
export const isFriendId = (x: unknown): x is FriendId =>
  typeof x === 'string' && /^f-[\w-]+$/.test(x);
export const driveId = (day: string) => ('m-' + day) as DriveId;
export const isDriveId = (x: unknown): x is DriveId =>
  typeof x === 'string' && /^m-\d{4}-\d\d-\d\d$/.test(x);
export const newTripId = () => ('t-' + randomHex(6)) as TripId;
export const isTripId = (x: unknown): x is TripId =>
  typeof x === 'string' && /^t-[0-9a-f]{12}$/.test(x);
