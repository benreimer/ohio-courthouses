// What each section of the menu can ask the rest of the app to do. screens.tsx supplies these, mostly from state.ts.
import type {readBackup} from './logic.js';
import type {Friend} from './friendsView.ts';
export type BackupFile = ReturnType<typeof readBackup>;   // a backup that has been read
export type Finished = {file: File; at: string};          // a backup that has been made, and when
type Typing = {finishTyping(): void};   // saves a note that is still being typed
// Restore, merge, rename and remove answer with what to tell the person. A failed save is told too, and changes nothing.
export type BackupActions = Typing & {
  backup(): Promise<Finished>;
  backedUp(at: string): void;   // the file is safely out of the app
  spreadsheet(): File;
  restore(b: BackupFile): Promise<string>;
};
export type FriendsActions = Typing & {
  merge(b: BackupFile, friend: Friend | undefined, name: string): Promise<string>;
  rename(friend: Friend, name: string): Promise<string>;
  remove(friend: Friend): Promise<string>;
};
export type SettingsActions = {useMapsApp(app: string): void};
