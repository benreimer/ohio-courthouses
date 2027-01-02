// What the Friends section says: in the list, and after a merge or a removal. No screen in here, so
// tests/unit can check it directly.
import {byName, mainVisits, type Merged} from './friends.ts';
import {leftOut} from '../backup/backupView.ts';
import {timeInWords} from '../shared/dates.ts';
import {notMerged, notSaved} from '../ui/troubleView.ts';
import type {Color, Friend, NotSaved, Saved} from '../shared/types.ts';

export const COLOR_NAMES: Record<Color, string> = {
  gold: 'Gold',
  orange: 'Orange',
  purple: 'Purple',
  green: 'Green',
  pink: 'Pink',
};

export const askHint = (friends: Friend[]) =>
  friends.length
    ? `To replace a list you already have, type the same name: ${friends.map(p => p.name).join(', ')}.`
    : 'Next time, this app will know the file is theirs.';
export const friendLines = (friends: Friend[], now = new Date()) =>
  byName(friends).map(friend => {
    const n = mainVisits(friend.visits).length;
    return {
      friend,
      detail: `${n === 1 ? '1 visit' : `${n} visits`}, merged ${timeInWords(friend.mergedAt, now)}`,
    };
  });

/* ---------- a file, or a name ---------- */
export const READING = 'Reading the file…';
export const OWN_FILE = "That's your own backup. Use Restore for that one.";
export const nameTakenBy = (name: string) => `You already have a friend called ${name}.`;

/* ---------- afterwards ---------- */
const GONE = "That friend isn't on this phone any more.";
export const friendNotSaved = (why: NotSaved) => (why === 'gone' ? GONE : notSaved(why));
export const removeSaid = (answer: Saved<{name: string}>) =>
  answer.ok ? `Removed ${answer.name}'s visits. Yours are unchanged.` : friendNotSaved(answer.why);
export function mergeSaid(answer: Merged): string {
  if (answer.ok) return mergedText(answer);
  return answer.why === 'empty'
    ? 'There are no visits in that file, so nothing was merged.'
    : notMerged(answer.why);
}
// a full phone, or a moment of trouble. The same thing can be tried again
export const canRetry = (answer: Merged | Saved) =>
  !answer.ok && (answer.why === 'full' || answer.why === 'failed');
function mergedText({
  friend: {name, visits},
  old,
  missing,
  strangers,
}: Extract<Merged, {ok: true}>): string {
  const n = mainVisits(visits).length;
  const added = old ? mainVisits(visits).filter(f => !old.visits[f]).length : n;
  const left = old ? mainVisits(old.visits).filter(f => !visits[f]).length : 0;
  const said =
    `Merged ${name}'s file: ${n === 1 ? '1 visit' : n + ' visits'}` +
    (old ? `, ${added} new` + (left ? `, ${left} removed` : '') : '') +
    '.' +
    (missing
      ? ` ${missing === 1 ? '1 photo was' : missing + ' photos were'} missing from it.`
      : '');
  return [said, leftOut(strangers)].filter(Boolean).join(' ');
}
