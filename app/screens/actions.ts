// What the start screen, the header, the menu and Settings can ask the rest of the app to do. Every
// other part has a list like this in its own folder. screenActions.ts supplies them all, mostly
// from state.ts.
import type {NoSpot} from '../near/location.ts';
import type {MapsActions} from '../places/MapsMenu.tsx';
import type {ListId} from '../shared/types.ts';
import type {UpdateActions} from '../updates/updateActions.ts';
export type SettingsActions = MapsActions & {
  // the switch. Answers with why the phone wasn't found, or null
  offerCheckIn(on: boolean): Promise<NoSpot | null>;
};
export type ListActions = {
  pick(): void; // leaves for the start screen, where the lists are
  choose(list: ListId): void;
  flip(list: ListId): void; // its switch in Everything
};
export type PlanActions = {plan(): void}; // leaves the menu for the trips
export type NumbersActions = {openNumbers(): void};
export type NoteActions = Pick<UpdateActions, 'reload'> & {
  stopPicking(): void;
  checkIn(): void; // marks a visit today to the place you are at, and opens its card
};
export type HeaderActions = NoteActions & {openBackup(): void};
