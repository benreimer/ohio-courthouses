// What near me can ask the rest of the app to do, and what anyone does who finds the phone.
import type {Near, Spotted} from '../shared/types.ts';
// Every time the phone says where it is, for the offer to check in. null: nowhere near Ohio
export type Spotting = {foundAt(spot: Spotted | null): void};
export type NearActions = Spotting & {
  nearNow(): Near; // as it is this moment
  move(part: Partial<Near>, refit?: boolean): void; // refit: bring near me into view on the map
  aim(on: boolean): void; // wait for a tap on the map, or stop waiting
};
