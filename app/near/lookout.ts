// Looks for the phone by itself, for the offer to check in: when the app is opened, and when
// someone comes back to it. Only with the switch on.
// No screen in here, so tests/unit can check it with a pretend phone and clock.
import {LASTS} from './checkIn.ts';
import type {NoSpot, permission, whereAmI} from './location.ts';
import type {Spotted, State} from '../shared/types.ts';
type Shared = {
  get(): Pick<State, 'checkIn' | 'here'>;
  offerCheckIn(on: boolean): void;
  foundAt(spot: Spotted | null): void;
};
type Phone = {permission: typeof permission; whereAmI: typeof whereAmI; clock(): number};
const PAUSE = 60_000; // coming straight back says nothing new

export function lookout(shared: Shared, phone: Phone) {
  const {clock} = phone;
  let looked = 0;
  let refused = false; // it said no, and asking again each time would be a nuisance
  async function look(): Promise<NoSpot | null> {
    looked = clock();
    const answer = await phone.whereAmI();
    refused = answer === 'refused';
    if (typeof answer !== 'string') {
      shared.foundAt(answer);
      return null;
    }
    if (answer === 'far') shared.foundAt(null);
    return answer;
  }
  return {
    async back() {
      const {checkIn, here} = shared.get();
      if (!checkIn) return;
      if (here && clock() - here.at > LASTS) shared.foundAt(null); // no clock ran in the meantime
      if (refused || clock() - looked < PAUSE) return;
      if ((await phone.permission()) !== 'denied') await look();
    },
    // for the switch. Answers with why the phone wasn't found, or null
    async turn(on: boolean): Promise<NoSpot | null> {
      shared.offerCheckIn(on);
      if (!on) return null;
      const why = await look();
      if (why === 'refused' || why === 'none') shared.offerCheckIn(false);
      return why;
    },
  };
}
