// Whose file is it, and what the Friends section says: in the list, and after a merge or a removal. No screen in here, so tests/unit can check it directly.
import {mainCourthouses} from './friends.ts';
import {timeInWords} from './dates.ts';
import type {Friend} from './types.ts';

export const named = (friends: Friend[], name: string) => friends.find(p => p.name.toLowerCase() === name.toLowerCase());
// Known by the id in the file. undefined means nobody knows yet, so the person has to say.
export const whose = (owner: string, me: string, friends: Friend[]): 'you' | Friend | undefined => !owner ? undefined : owner === me ? 'you' : friends.find(p => p.owner === owner);
export const askHint = (friends: Friend[]) => friends.length ? `To replace a list you already have, type the same name: ${friends.map(p => p.name).join(', ')}.` : 'Next time, this app will know the file is theirs.';
export const friendLines = (friends: Friend[], now = new Date()) => [...friends].sort((a, b) => a.name.localeCompare(b.name)).map(friend => {
  const n = mainCourthouses(friend.visits).length; return {friend, detail: `${n === 1 ? '1 visit' : `${n} visits`}, merged ${timeInWords(friend.mergedAt, now)}`};
});

/* ---------- afterwards ---------- */
export const NOTHING_MERGED = 'There are no visits in that file, so nothing was merged.', GONE = "That friend isn't on this phone any more.";
export const removedText = (name: string) => `Removed ${name}'s visits. Yours are unchanged.`;
export function mergedText(name: string, old: Pick<Friend, 'visits'> | undefined, visits: Friend['visits'], missing: number): string {
  const n = mainCourthouses(visits).length, added = old ? mainCourthouses(visits).filter(f => !old.visits[f]).length : n, left = old ? mainCourthouses(old.visits).filter(f => !visits[f]).length : 0;
  return `Merged ${name}'s file: ${n === 1 ? '1 visit' : n + ' visits'}` + (old ? `, ${added} new` + (left ? `, ${left} removed` : '') : '') + '.' + (missing ? ` ${missing === 1 ? '1 photo was' : missing + ' photos were'} missing from it.` : '');
}
