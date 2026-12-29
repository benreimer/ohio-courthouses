// Whose file is it, and what the friends list says. No screen in here, so tests/unit can check it directly.
import {mains, when} from './logic.js';
export type Friend = {id: string; name: string; owner: string; mergedAt: string; visits: Record<string, {visitedOn: string; notes: string; photoIds: string[]}>};

export const named = (friends: Friend[], name: string) => friends.find(p => p.name.toLowerCase() === name.toLowerCase());
// Known by the id in the file. undefined means nobody knows yet, so the person has to say.
export const whose = (owner: string, me: string, friends: Friend[]): 'you' | Friend | undefined => !owner ? undefined : owner === me ? 'you' : friends.find(p => p.owner === owner);
export const askHint = (friends: Friend[]) => friends.length ? `To replace a list you already have, type the same name: ${friends.map(p => p.name).join(', ')}.` : 'Next time, this app will know the file is theirs.';
export const friendLines = (friends: Friend[], now = new Date()) => [...friends].sort((a, b) => a.name.localeCompare(b.name)).map(friend => {
  const n = mains(friend.visits).length; return {friend, detail: `${n === 1 ? '1 visit' : `${n} visits`}, merged ${when(friend.mergedAt, now)}`};
});
