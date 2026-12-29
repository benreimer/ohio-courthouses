// A visit as the app has it, and as it is written down. Also the ids for photos and people, and how many visits aren't in a backup.
import type {PlaceId} from './ids.ts';
import type {Visit} from './types.ts';

export type Visits = ReadonlyMap<PlaceId, Visit>;
export const isPic = (x: unknown): x is string => typeof x === 'string' && /^[\w-]{6,80}$/.test(x);
export const isId = (x: unknown): x is string => typeof x === 'string' && /^u-[0-9a-f]{16}$/.test(x);
export const random = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
export const newId = () => 'p-' + Date.now().toString(36) + '-' + random(6);
export const rec = (d: string, n?: unknown, p?: unknown, at?: unknown): Visit => ({d, n: typeof n === 'string' ? n.slice(0, 5000) : '', p: Array.isArray(p) ? p.filter(isPic) : [], at: typeof at === 'string' ? at : ''});
export const row = (id: PlaceId, v: Visit) => ({id, visitedOn: v.d, notes: v.n, photoIds: v.p, updatedAt: v.at});
export const notKept = (saved: Visits, lastBackup: string) => [...saved.values()].filter(v => v.at > lastBackup).length;
