// What each part of the screen can ask the rest of the app to do. screens.tsx supplies these, mostly from state.ts.
import type {CountyCode, FriendId, PlaceId, TripId} from './ids.ts';
import type {BackupFile} from './backup.ts';
import type {Found} from './updates.ts';
import type {Near, OpenTrip, Start, Visit} from './types.ts';
export type Finished = {file: File; at: string};          // a backup that has been made, and the moment it is from
type Typing = {finishTyping(): void};   // saves a note that is still being typed
// Restore, merge, rename and remove answer with what to tell the person. A failed save is told too, and changes nothing.
export type BackupActions = Typing & {
  backup(): Promise<Finished>;
  backedUp(at: string): void;   // the file is safely out of the app
  spreadsheet(): File;
  restore(b: BackupFile): Promise<string>;
};
export type FriendsActions = Typing & {   // friend and id: the friend's id, never a copy of the friend, which could be out of date
  merge(b: BackupFile, friend: FriendId | undefined, name: string): Promise<string>;
  rename(id: FriendId, name: string): Promise<string>;
  remove(id: FriendId): Promise<string>;
};
export type SettingsActions = {useMapsApp(app: string): void};
export type UpdateActions = {
  checkForUpdate(): Promise<Found>;
  reload(): void;   // opens the new version, once everything typed is saved
};
export type PlanActions = {plan(): void};   // leaves the menu for the trips
export type CardActions = Typing & SettingsActions & {
  visitNow(id: PlaceId): Visit | null;   // your visit as it is this moment, with any note still being typed. Ask for this before changing it
  save(id: PlaceId, visit: Visit | null, pictures?: {drop?: string[]}): Promise<boolean>;   // null removes it, and drop deletes photos
  addPhotos(id: PlaceId, files: File[]): Promise<number>;   // answers how many couldn't be read
  typeNote(id: PlaceId, text: string, saved: (text: string) => void): void;
  leaveNote(): void;
  close(): void;
};
export type NearActions = {
  nearNow(): Near;   // as it is this moment
  move(part: Partial<Near>, refit?: boolean): void;   // refit: bring near me into view on the map
  aim(on: boolean): void;   // wait for a tap on the map, or stop waiting
};
export type TripActions = {
  openNow(): OpenTrip | null;   // the trip that is open this moment, and the stop it starts at
  open(id: string): void;       // one of the trips, pre-built or saved
  startAt(stop: string): void;
  see(id: CountyCode): void;    // that county's card
  choose(): void;               // back to all the trips
  save(name: string): Promise<string>;   // the open one. These three answer '' once the phone has it, or else why it doesn't
  rename(id: TripId, name: string): Promise<string>;
  remove(id: TripId): Promise<string>;
  close(): void;
};
export type HeaderActions = Pick<UpdateActions, 'reload'> & {stopPicking(): void; openBackup(): void};
export type MapActions = {
  open(id: CountyCode): void;
  startAt(spot: Pick<Start, 'lat' | 'lng'>): void;   // the tap that was waited for
  stopPicking(): void;
};
