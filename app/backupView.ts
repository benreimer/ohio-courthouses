// What the Backup section says about the last backup.
import {when} from './logic.js';
export function keptText({visits, lastBackup, changed}: {visits: number; lastBackup: string; changed: number}, now = new Date()) {   // changed: visits altered since
  if (!visits) return ''; if (!lastBackup) return 'No backup yet.';
  return `Last backup ${when(lastBackup, now)}. ${changed ? `${changed === 1 ? '1 visit has' : `${changed} visits have`} changed since.` : 'Nothing has changed since.'}`;
}
