// What can change about the miles driven.
import {swap, type Core} from './core.ts';

export function milesChanges({store, get, set, inTurn, write}: Core) {
  return {
    // null removes them
    saveDrive: (day: string, miles: number | null) =>
      inTurn(async () => {
        const drive = miles === null ? null : {day, miles, updatedAt: new Date().toISOString()};
        const saved = await write(drive ? store.saveDrive(drive) : store.removeDrive(day));
        if (saved.ok) set({drives: swap(get().drives, day, drive)});
        return saved;
      }),
  };
}
