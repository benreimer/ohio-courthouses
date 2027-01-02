// What is said about miles driven. No screen in here, so tests/unit can check it directly.
import {shortDate} from '../shared/dates.ts';
import {MOST_MILES, type Offer} from './drives.ts';
import {joinNames} from '../shared/names.ts';
import type {Place} from '../places/places.ts';
import type {DayMiles, State} from '../shared/types.ts';

const inWords = (n: number) => n.toLocaleString('en-US', {maximumFractionDigits: 1});
export const milesSaid = (n: number) => (n === 1 ? '1 mile' : `${inWords(n)} miles`);
export const WHERE_FROM =
  "One number for each day, such as from your car's trip meter. The app can't measure it.";
export const BAD_MILES = `Type the miles of that day, between 0.1 and ${inWords(MOST_MILES)}.`;
export const BAD_DAY = "Pick a day that isn't in the future.";
export const savedLine = ({day, miles}: Pick<DayMiles, 'day' | 'miles'>) =>
  `Saved: ${milesSaid(miles)} on ${shortDate(day)}.`;
export const milesOn = ({day, miles}: Pick<DayMiles, 'day' | 'miles'>) =>
  `${milesSaid(miles)}, ${shortDate(day)}`;
export const removedLine = (day: string) => `Removed the miles of ${shortDate(day)}.`;
export const daysInOrder = (drives: State['drives']) =>
  [...drives.values()]
    .sort((a, b) => b.day.localeCompare(a.day))
    .map(({day, miles}) => ({day, date: shortDate(day), miles: milesSaid(miles)}));
// beside the day that is picked, to help remember
export function visitedOn(day: string, places: readonly Pick<Place, 'name' | 'visit'>[]): string {
  const names = places.filter(p => p.visit?.visitedOn === day).map(p => p.name);
  return names.length ? `You visited ${joinNames(names)} that day.` : '';
}
// on a trip whose stops you have all visited. button: '' if that day has miles already
export const offerLines = ({day, miles, has}: Offer) =>
  has === null
    ? {
        text: 'Did you drive it as planned?',
        button: `Add ${milesSaid(miles)} to ${shortDate(day)}`,
      }
    : {text: `Your numbers have ${milesSaid(has)} on ${shortDate(day)}.`, button: ''};
