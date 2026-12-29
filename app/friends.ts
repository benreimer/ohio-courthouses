// What is kept of a friend: a list of their own, read from the file they sent, and their name.
import {readVisits, type BackupFile, type Codes} from './logic.ts';
import {counted, placesIn, type PlaceId} from './ids.ts';
import type {Friend, Photo} from './types.ts';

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
