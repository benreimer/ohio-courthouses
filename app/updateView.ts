// What people are told about a new version, at the top of the screen and in the Menu.
import type {Found} from './updates.ts';
export type Checked = Found | 'looking' | null; // null: nobody has asked yet
export const UPDATE_READY = 'A new version is ready.';
export function checkedText(checked: Checked, update: boolean, version: string): string {
  // update: it has arrived, whoever asked
  if (update || checked === 'ready') return UPDATE_READY;
  return !checked
    ? ''
    : {
        looking: 'Checking…',
        latest: `You have the latest version, ${version}.`,
        coming: 'A new version is on its way. Try again in a few minutes.',
        failed: "Couldn't check. Make sure you have a signal, then try again.",
      }[checked];
}
