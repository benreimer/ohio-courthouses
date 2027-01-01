// What the switch for the offer to check in says. The offer itself is in headerView.ts.
import {noSpot} from './locationView.ts';
import type {NoSpot} from './location.ts';
export const WHAT_IT_DOES =
  "The app looks for where you are when you open it or come back to it. At a courthouse you haven't visited, one tap marks the visit. Your location stays on this phone.";
const AGAIN = 'The app looks again each time you come back to it.';
// the switch goes back off after the first two, because it could never work
export const notFoundNow = (why: NoSpot) =>
  why === 'slow' || why === 'lost'
    ? `The phone couldn't find you this time. ${AGAIN}`
    : noSpot(why, {
        or: 'keep marking visits yourself',
        pick: 'You can still mark visits yourself.',
        start: AGAIN,
      });
