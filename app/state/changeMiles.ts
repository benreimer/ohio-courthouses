// What can change about the miles driven.
import {notSaved} from './troubleView.ts';
import {swap, type Core} from './core.ts';

export function milesChanges({store, get, set, inTurn}: Core) {
  return {
    // null removes them. Answers '' once the phone has it, or else why it doesn't
    saveDrive: (day: string, miles: number | null) =>
      inTurn(async () => {
        const drive = miles === null ? null : {day, miles, updatedAt: new Date().toISOString()};
        try {
          await (drive ? store.saveDrive(drive) : store.removeDrive(day));
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        set({drives: swap(get().drives, day, drive)});
        return '';
      }),
  };
}
