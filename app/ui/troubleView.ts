// What the app says when something couldn't be read or saved: what happened, and what to do or what
// is still safe. No screen in here, so tests/unit can check it directly.
import type {NotSaved, Trouble} from '../shared/types.ts';

// out of storage. Anything else is worth another try
const FULL = "That didn't save: the phone is out of storage.";
const TRY_AGAIN = "That didn't save. Close the app, open it again and retry.";
export const notSaved = (why: NotSaved) => (why === 'full' ? FULL : TRY_AGAIN);
export const notRestored = (why: NotSaved) =>
  why === 'full'
    ? 'The phone is out of storage, so nothing was restored.'
    : "That file couldn't be restored. Nothing was changed.";
export const notMerged = (why: NotSaved) =>
  why === 'full' ? 'The phone is out of storage, so nothing was merged.' : TRY_AGAIN;

export const NO_TRIP = "That trip isn't on this phone any more.";

// at the top of the screen, and on the card of the visit it is about
const TROUBLE: Record<Trouble['why'], string> = {
  full: FULL,
  failed: TRY_AGAIN,
  gone: NO_TRIP, // only a trip's start is changed without a form to say it on
  'no map': "The map didn't load. Check your signal and open the app again.",
  locked:
    "This phone won't let the app save visits. Close it, open it again, and check that storage isn't full.",
};
export const troubleSaid = (trouble: Trouble | null) => (trouble ? TROUBLE[trouble.why] : '');
