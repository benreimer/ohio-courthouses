// Miles driven: one number for a day. The app can't follow the phone, so someone types it in, or
// takes the miles of a trip that is finished.
import {okDate, isStamp} from '../shared/dates.ts';
import {driveId} from '../shared/ids.ts';
import {sumOf} from './trips.ts';
import type {DayMiles, State, Trip, Unchecked, Visit} from '../shared/types.ts';

export const MOST_MILES = 2000; // in one day
const tenth = (n: number) => Math.round(n * 10) / 10;
const fits = (n: unknown): n is number => typeof n === 'number' && n >= 0.1 && n <= MOST_MILES;
// null if it isn't a number of miles
export function readMiles(typed: string): number | null {
  const plain = typed.trim().replace(/,(?=\d{3}\b)/g, '');
  const miles = /^\d+(\.\d*)?$|^\.\d+$/.test(plain) ? tenth(Number(plain)) : 0;
  return fits(miles) ? miles : null;
}
// from the phone or a file
export const cleanDrives = (rows: readonly unknown[]): Map<string, DayMiles> =>
  new Map(
    rows.flatMap(row => {
      const {day, miles, updatedAt} = (row ?? {}) as Unchecked<DayMiles>;
      if (!okDate(day) || !fits(miles)) return [];
      return [[day, {day, miles: tenth(miles), updatedAt: isStamp(updatedAt) ? updatedAt : ''}]];
    }),
  );
// How many days the last backup doesn't have as they are now.
export const drivesNotKept = ({
  drives,
  restored,
  lastBackup,
}: Pick<State, 'drives' | 'restored' | 'lastBackup'>) =>
  [...drives.values()].filter(
    d => d.updatedAt > lastBackup || (restored[driveId(d.day)] ?? '') > lastBackup,
  ).length;

export type Driven = {miles: number; days: number; years: {year: string; miles: number}[]};
// the newest year first
export function sumOfDrives(drives: State['drives']): Driven {
  const all = [...drives.values()];
  const sum = (some: readonly DayMiles[]) => tenth(some.reduce((n, d) => n + d.miles, 0));
  const years = [...new Set(all.map(d => d.day.slice(0, 4)))].sort().reverse();
  return {
    miles: sum(all),
    days: all.length,
    years: years.map(year => ({year, miles: sum(all.filter(d => d.day.startsWith(year)))})),
  };
}
// Once you have been to every stop of a trip, its miles can go to the day of the last one. Not if
// it took longer than this: then it was never one drive. has: what that day has already
const MOST_DAYS = 7;
const daysApart = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
export type Offer = {day: string; miles: number; has: number | null};
export function offerFor(
  trip: Pick<Trip, 'stops' | 'way'>,
  stops: readonly {visit: Visit | null}[],
  drives: State['drives'],
): Offer | null {
  const days = stops.flatMap(s => s.visit?.visitedOn ?? []).sort();
  const [first, day] = [days[0], days.at(-1)];
  if (!first || !day || days.length < stops.length) return null;
  if (daysApart(first, day) > MOST_DAYS) return null;
  return {day, miles: Math.max(1, Math.round(sumOf(trip)[0])), has: drives.get(day)?.miles ?? null};
}
