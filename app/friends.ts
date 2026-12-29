// What is kept of a friend: a list of their own, read from the file they sent. Also whose file it is, and their name.
import {readVisits, type BackupFile} from './backup.ts';
import type {Codes, Friend, Photo} from './types.ts';
import {counted, placesIn, type FriendId, type PlaceId} from './ids.ts';

export const joinNames = (a: readonly string[]) => a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : `${a[0]} and ${a.length - 1} others`;
export const tidyName = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, 40);
export const mainCourthouses = (visits: Readonly<Record<PlaceId, unknown>>) => placesIn(visits).filter(counted);
/* ---------- whose file is it ---------- */
export const named = (friends: Friend[], name: string) => friends.find(p => p.name.toLowerCase() === name.toLowerCase());
const from = (owner: string, friends: Friend[]) => owner ? friends.find(p => p.owner === owner) : undefined;
// Known by the id in the file. undefined means nobody knows yet, so the person has to say.
export const whose = (owner: string, me: string, friends: Friend[]): 'you' | Friend | undefined => owner && owner === me ? 'you' : from(owner, friends);
// The friend whose list a file replaces, if any. The id in the file says it best, then the friend who was picked, then the name.
export const replacedBy = (owner: string, picked: FriendId | undefined, name: string, friends: Friend[]) => from(owner, friends) ?? friends.find(p => p.id === picked) ?? named(friends, name);

/* ---------- reading it ---------- */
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
