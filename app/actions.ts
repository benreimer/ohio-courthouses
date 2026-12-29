// What each part of the screen can ask the rest of the app to do. screens.tsx supplies these, mostly from state.ts.
import type {readBackup} from './logic.js';
import type {Friend} from './friendsView.ts';
import type {Visit} from './listView.ts';
import type {Near, Start} from './state.ts';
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
export type PlanActions = {plan(): void};   // leaves the menu for the trips
export type CardActions = Typing & SettingsActions & {
  visitNow(id: string): Visit | null;   // your visit as it is this moment, with any note still being typed. Ask for this before changing it
  save(id: string, visit: Visit | null, pictures?: {drop?: string[]}): Promise<boolean>;   // null removes it, and drop deletes photos
  addPhotos(id: string, files: File[]): Promise<number>;   // answers how many couldn't be read
  typeNote(id: string, text: string, saved: (text: string) => void): void;
  leaveNote(): void;
  close(): void;
};
export type NearActions = {
  nearNow(): Near;   // as it is this moment
  move(part: Partial<Near>, refit?: boolean): void;   // refit: bring near me into view on the map
  aim(on: boolean): void;   // wait for a tap on the map, or stop waiting
};
export type TripActions = {
  open(id: string): void;       // one of the trips
  startAt(stop: string): void;
  see(id: string): void;        // that county's card
  choose(): void;               // back to all the trips
  close(): void;
};
export type HeaderActions = {stopPicking(): void; reload(): void; openBackup(): void};
export type MapActions = {
  open(id: string): void;
  startAt(spot: Pick<Start, 'lat' | 'lng' | 'label'>): void;   // the tap that was waited for
  stopPicking(): void;
};
