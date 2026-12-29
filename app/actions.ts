// What the Backup and Friends sections can ask the rest of the app to do. main.js supplies these.
import type {readBackup} from './logic.js';
import type {Friend} from './friendsView.ts';
export type BackupFile = ReturnType<typeof readBackup>;   // a backup that has been read
export type Finished = {file: File; at: string};          // a backup that has been made, and when
export type Actions = {
  finishTyping(): void;                    // saves a note that is still being typed
  backup(): Promise<Finished>;
  backedUp(at: string): void;              // the file is safely out of the app
  spreadsheet(): File;
  // These answer with what to tell the person. A failed save is told too, and changes nothing.
  restore(b: BackupFile): Promise<string>;
  merge(b: BackupFile, friend: Friend | undefined, name: string): Promise<string>;
  rename(friend: Friend, name: string): Promise<string>;
  remove(friend: Friend): Promise<string>;
};
