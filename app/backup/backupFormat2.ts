// Format 2: a ZIP with visits.json, and the photos next to it. From app-2 to 1.5.0.
// Finished. Someone may still have one, so this file never changes again, and a test checks that.
import type {Entry3} from './backupFormat3.ts';
import type {Unchecked} from '../shared/types.ts';

export type Entry2 = {
  fips: string;
  county: string; // for people, down to the address. The app goes by fips
  courthouse: string;
  address: string;
  visitedOn: string | null; // null: only the second building was seen
  notes: string;
  updatedAt: string;
  photos: {id: string; file?: string}[]; // no file: the phone has lost it. Since 1.3.5
  secondBuilding?: {name: string; address: string; seenOn: string | null; updatedAt: string};
};
// Format 3 says a visit the same way. What is new in it is the list of saved trips next to them.
export const toFormat3 = (entry: Unchecked<Entry2>): Unchecked<Entry3> => entry;
