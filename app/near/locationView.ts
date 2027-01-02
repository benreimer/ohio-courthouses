// Why the app couldn't find where the phone is, in words. What to do instead
// is up to the panel that asked.
import type {NoSpot} from './location.ts';
// or: follows "Try again, or". pick: when there is no use trying again. start:
// when the phone is too far away
export type Instead = {or: string; pick: string; start: string};
export const noSpot = (why: NoSpot, {or, pick, start}: Instead) =>
  ({
    slow: `The phone didn't answer. Try again, or ${or}.`,
    none: `This browser can't read your location. ${pick}`,
    far: `You're a long way from Ohio. ${start}`,
    refused: `The phone didn't allow it. Check Location Services in the phone's settings, or ${or}.`,
    lost: `The phone couldn't find where you are. Try again outside, or ${or}.`,
  })[why];
