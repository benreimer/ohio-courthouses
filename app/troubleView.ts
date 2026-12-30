// What the app says when something couldn't be read or saved: what happened, and what to do or what
// is still safe. No screen in here, so tests/unit can check it directly.
export const NO_MAP = "The map didn't load. Check your signal and open the app again.";
export const NO_STORAGE =
  "This phone won't let the app save visits. Close it, open it again, and check that storage isn't full.";
// full: the phone is out of storage. Anything else is worth another try.
export const notSaved = (full: boolean) =>
  full
    ? "That didn't save: the phone is out of storage."
    : "That didn't save. Close the app, open it again and retry.";
export const notRestored = (full: boolean) =>
  full
    ? 'The phone is out of storage, so nothing was restored.'
    : "That file couldn't be restored. Nothing was changed.";
export const notMerged = (full: boolean) =>
  full ? 'The phone is out of storage, so nothing was merged.' : notSaved(false);
