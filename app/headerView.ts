// What the top of the screen says. No screen in here, so tests/unit can check it directly.
import {UPDATE_READY} from './updateView.ts';
export type Top = {
  picking: boolean;
  trouble: string;
  ready: boolean;
  update: boolean;
  loose: number; // visits that aren't in a backup yet
  seen: number;
  all: number;
  together: boolean; // counties that count toward the goal, and whose goal it is
};
export type TopLine = {text: string; button?: [id: 'nopick' | 'fresh' | 'backup', label: string]};
export function topLine({
  picking,
  trouble,
  ready,
  update,
  loose,
  seen,
  all,
  together,
}: Top): TopLine {
  // the most pressing first
  if (picking) return {text: 'Tap the map where you are.', button: ['nopick', 'Cancel']};
  if (trouble || !ready) return {text: trouble || 'Loading your visits…'};
  if (update) return {text: UPDATE_READY, button: ['fresh', 'Reload']};
  if (loose >= 5) return {text: `${loose} visits aren't backed up.`, button: ['backup', 'Back up']};
  if (seen === all)
    return {
      text: together ? 'Together you have visited every one.' : 'You have visited every one.',
    };
  return {text: seen ? `${all - seen} to go.` : "Tap a county once you've seen its courthouse."};
}
