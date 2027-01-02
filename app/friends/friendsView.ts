// What the Friends section says: in the list, and after a merge or a removal. No screen in here, so
// tests/unit can check it directly.
import {byName, mainVisits} from './friends.ts';
import {leftOut} from '../backup/backupView.ts';
import {timeInWords} from '../shared/dates.ts';
import type {Color, Friend} from '../shared/types.ts';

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
export const NOTHING_MERGED = 'There are no visits in that file, so nothing was merged.';
export const GONE = "That friend isn't on this phone any more.";
export const removedText = (name: string) => `Removed ${name}'s visits. Yours are unchanged.`;
export function mergedText(
  name: string,
  old: Pick<Friend, 'visits'> | undefined,
  visits: Friend['visits'],
  missing: number,
  strangers = 0,
): string {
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
