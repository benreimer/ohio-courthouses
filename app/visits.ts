// A visit as the app has it and as it is written down, and how many aren't in a backup.
import {isPhotoId, type PlaceId} from './ids.ts';
import type {Visit, Visits} from './types.ts';

export const makeVisit = (d: string, n?: unknown, p?: unknown, at?: unknown): Visit => ({
  d,
  n: typeof n === 'string' ? n.slice(0, 5000) : '',
  p: Array.isArray(p) ? p.filter(isPhotoId) : [],
  at: typeof at === 'string' ? at : '',
});
export const visitRow = (id: PlaceId, v: Visit) => ({
  id,
  visitedOn: v.d,
  notes: v.n,
  photoIds: v.p,
  updatedAt: v.at,
});
export const notKept = (saved: Visits, lastBackup: string) =>
  [...saved.values()].filter(v => v.at > lastBackup).length;
