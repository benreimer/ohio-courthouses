// What Backup in the menu can ask the rest of the app to do, and what it gets back.
import type {BackupFile} from './backup.ts';
import type {Restored} from './restore.ts';
import type {Saved, Typing} from '../shared/types.ts';
// photos that a visit lists and the phone no longer has. place: as it is called in a sentence
export type Lost = {place: string; photos: number};
// a backup that has been made, the moment it is from, and what couldn't go in it
export type Finished = {file: File; at: string; lost: Lost[]};
// A restore that fails changes nothing.
export type BackupActions = Typing & {
  backup(): Promise<Finished>;
  backedUp(at: string): void; // the file is safely out of the app
  spreadsheet(): File;
  restore(b: BackupFile): Promise<Saved<Restored>>;
};
