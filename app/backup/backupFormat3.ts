// Format 3: format 2 with the saved trips next to the visits. From 1.6.0 to 1.13.0.
// Finished. Someone may still have one, so this file never changes again, and a test checks that.
import type {Entry4} from './backupFormat4.ts';
import type {Unchecked} from '../shared/types.ts';

export type Entry3 = {
  fips: string;
  county: string; // for people, down to the address. The app goes by fips
  courthouse: string;
  address: string;
  visitedOn: string | null; // null: only the second building was seen
  notes: string;
  updatedAt: string;
  photos: {id: string; file?: string}[]; // no file: the phone has lost it
  secondBuilding?: {name: string; address: string; seenOn: string | null; updatedAt: string};
};
// where a trip starts or ends. spot: not a town but someone's own place, so this is only the
// closest one, and the drive between it and the courthouse next to it is rounded
type End3 = {lat: number; lng: number; town: string; spot: boolean};
export type Trip3 = {
  id: string;
  name: string;
  savedAt: string;
  from: string; // the stop it starts at
  already: string[]; // stops visited earlier on the day it was saved
  stops: [fips: string, milesToNext: number, minutesToNext: number][];
} & (
  | {hours: [low: number, high: number]; days?: number} // a loop
  | {
      // one way
      way: {
        from: End3;
        to: End3;
        first: [miles: number, minutes: number]; // to the first stop
        line: readonly (readonly [lat: number, lng: number])[];
      };
    }
);
// Format 4 says which place it is in place of which county, because there are other places too. A
// courthouse goes by the code of its county, so the ID is the same
export const toFormat4 = ({fips, courthouse, ...rest}: Unchecked<Entry3>): Unchecked<Entry4> => ({
  place: fips,
  name: courthouse,
  ...rest,
});
