// What is kept of a friend: a list of their own, read from the file
// they sent. Also whose file it is.
import {readVisits, strangers, withOwn, type BackupFile} from '../backup/backup.ts';
import {cleanVisits} from '../places/visits.ts';
import type {
  Sites,
  Color,
  Friend,
  FriendVisit,
  Photo,
  Saved,
  Unchecked,
  Visit,
} from '../shared/types.ts';
import {counted, placesIn, type FriendId, type PlaceId} from '../shared/ids.ts';
import {named} from '../shared/names.ts';

export const mainVisits = (visits: Readonly<Record<PlaceId, unknown>>) =>
  placesIn(visits).filter(counted);
export const byName = <T extends {name: string}>(friends: readonly T[]) =>
  [...friends].sort((a, b) => a.name.localeCompare(b.name));
/* ---------- their colors ---------- */
export const COLORS: readonly Color[] = ['gold', 'orange', 'purple', 'green', 'pink'];
// for a new friend: one that nobody has, or else the one that is used least
export function nextColor(friends: readonly Pick<Friend, 'color'>[]): Color {
  const used = (color: Color) => friends.filter(p => p.color === color).length;
  return COLORS.reduce((least, color) => (used(color) < used(least) ? color : least));
}

/* ---------- whose file is it ---------- */
const from = (owner: string, friends: Friend[]) =>
  owner ? friends.find(p => p.owner === owner) : undefined;
// Known by the id in the file. undefined means nobody knows yet, so the person has to say.
export const whose = (owner: string, me: string, friends: Friend[]): 'you' | Friend | undefined =>
  owner && owner === me ? 'you' : from(owner, friends);
// The friend whose list a file replaces, if any. The id in the file says it best, then the friend
// who was picked, then the name.
export const replacedBy = (
  owner: string,
  picked: FriendId | undefined,
  name: string,
  friends: Friend[],
) => from(owner, friends) ?? friends.find(p => p.id === picked) ?? named(friends, name);

/* ---------- reading it ---------- */
// what is kept of a friend's visit. When they last changed it is theirs to know
const kept = ({updatedAt, ...visit}: Visit): FriendVisit => visit;
// Reads a friend's file into a list of its own. Their photos get the friend's id in
// front, so they can't replace yours.
// old: their list as it is here now, which may have photos they have lost since.
export function planMerge(
  backup: Pick<BackupFile, 'data' | 'zip'>,
  by: Sites,
  id: string,
  old?: Pick<Friend, 'visits'>,
) {
  const plan: {visits: Friend['visits']; photos: Photo[]; missing: number; strangers: number} = {
    visits: {},
    photos: [],
    missing: 0,
    strangers: strangers(backup, by),
  };
  const theirs = (photo: string) => id + '-' + photo;
  const fits = (photo: string) => photo.length < 60; // both ids together have to stay a valid id
  for (const read of readVisits(backup, by)) {
    const own = old?.visits[read.id]?.photoIds ?? [];
    const {visit, photos, missing} = withOwn(read, p => own.includes(theirs(p)));
    const good = photos.filter(p => fits(p.id));
    plan.visits[read.id] = kept({...visit, photoIds: visit.photoIds.filter(fits).map(theirs)});
    plan.photos.push(...good.map(p => ({...p, id: theirs(p.id)})));
    plan.missing += missing + photos.length - good.length;
  }
  return plan;
}
// What a merge answers. old: as they were before, if they were here. missing: photos that weren't
// in the file. strangers: visits to places this version doesn't have. empty: the file has no visits
export type Merged =
  | Saved<{
      friend: Pick<Friend, 'name' | 'visits'>;
      old: Pick<Friend, 'visits'> | undefined;
      missing: number;
      strangers: number;
    }>
  | {ok: false; why: 'empty'};
const photosIn = (visits: Friend['visits']) => Object.values(visits).flatMap(v => v.photoIds);
// The photos in a friend's old list that their new one no longer has.
export const oldPhotos = (old: Pick<Friend, 'visits'> | undefined, visits: Friend['visits']) => {
  const have = new Set(photosIn(visits));
  return old ? photosIn(old.visits).filter(x => !have.has(x)) : [];
};

/* ---------- from the phone ---------- */
// The friends whose lists can be shown, each visit checked as yours are. One with nothing
// readable in the list stays, so it can still be removed or merged again.
export function cleanFriends(rows: readonly unknown[], by: Sites): Map<FriendId, Friend> {
  const friends = new Map<FriendId, Friend>();
  for (const row of rows) {
    const {id, name, color, owner, mergedAt, visits} = (row ?? {}) as Partial<Friend>;
    if (typeof id !== 'string' || typeof name !== 'string') continue;
    const list = Object.entries<Unchecked<Visit>>(visits ?? {}).map(([id, visit]) => ({
      ...visit,
      id,
    }));
    friends.set(id, {
      id,
      name,
      // friends were all gold before each had a color
      color: COLORS.find(c => c === color) ?? 'gold',
      owner: typeof owner === 'string' ? owner : '',
      mergedAt: typeof mergedAt === 'string' ? mergedAt : '',
      visits: Object.fromEntries([...cleanVisits(list, by)].map(([id, v]) => [id, kept(v)])),
    });
  }
  return friends;
}
