// What can be asked about a new version.
import type {Found} from './updates.ts';
export type UpdateActions = {
  checkForUpdate(): Promise<Found>;
  reload(): void; // opens the new version, once everything typed is saved
};
