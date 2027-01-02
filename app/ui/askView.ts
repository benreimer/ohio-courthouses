// What the box says before something is deleted: which thing it is, everything that goes with it,
// and whether it can come back. No screen in here, so tests/unit can check it directly.
import {shortDate} from '../shared/dates.ts';
import {milesSaid} from '../trips/drivesView.ts';
import type {Visit} from '../shared/types.ts';
// yes and no: what each button does, in its own words
export type Question = {title: string; about: string; detail: string; yes: string; no: string};

export function askRemoveVisit(called: string, visit: Visit): Question {
  const photos = visit.photoIds.length;
  const note = visit.notes.trim() ? ['note'] : [];
  const undo = 'You can undo this right after.';
  const detail = photos
    ? `Its ${[...note, photos === 1 ? 'photo' : photos + ' photos'].join(' and ')} will be deleted from this app. This can't be undone.`
    : note.length
      ? `Its note will go too. ${undo}`
      : undo;
  return {
    title: 'Remove this visit?',
    about: `${called}, ${shortDate(visit.visitedOn)}`,
    detail,
    yes: 'Remove visit',
    no: 'Keep visit',
  };
}
export const askDeletePhoto = (called: string, label: string): Question => ({
  title: 'Delete this photo?',
  about: `${label}, ${called}`,
  detail: "It will be deleted from this app. This can't be undone.",
  yes: 'Delete photo',
  no: 'Keep photo',
});
export const askRemoveFriend = (name: string, about: string): Question => ({
  title: `Remove ${name}?`,
  about,
  detail: `${name}'s visits, notes and photos will be deleted from this app. Yours won't change. To get them back, merge their file again.`,
  yes: 'Remove friend',
  no: 'Keep friend',
});
export const askRemoveTrip = (name: string, about: string): Question => ({
  title: `Remove ${name}?`,
  about,
  detail: "Your visits won't change. The trip can't be brought back.",
  yes: 'Remove trip',
  no: 'Keep trip',
});
export const askRemoveMiles = (day: string, miles: number): Question => ({
  title: 'Remove these miles?',
  about: `${milesSaid(miles)}, ${shortDate(day)}`,
  detail: 'Your visits that day stay.',
  yes: 'Remove miles',
  no: 'Keep miles',
});
