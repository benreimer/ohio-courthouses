// What your numbers and the badges say, on the screen and on the picture of a badge. No screen in
// here, so tests/unit can check it directly.
import {shortDate} from '../shared/dates.ts';
import {joinNames} from '../shared/names.ts';
import {entryOf} from '../places/lists.ts';
import type {Badge} from './badges.ts';
import type {Numbers} from './numbers.ts';
import type {ListId} from '../shared/types.ts';

export const NO_NUMBERS = 'Mark your first visit, and your numbers start here.';
export const ONLY_YOURS = "Only your own visits count here, and not your friends'.";
export const SHARE_AGAIN = 'The picture is ready. Tap Share once more.';
export const NO_PICTURE = "This phone couldn't make the picture.";

// above the bars of the groups, or '' if there are none
export const groupedBy = (lists: readonly ListId[]) =>
  lists.length > 1 ? 'By type' : (entryOf(lists[0]!).grouped?.title ?? '');
export type Tile = {label: string; value: string; small: string};
export function tilesOf(n: Numbers): Tile[] {
  const {visited, total, busiest, first, latest, oldest, newest, driven} = n;
  const miles = driven.days
    ? [
        {
          label: 'Miles driven',
          value: Math.round(driven.miles).toLocaleString('en-US'),
          small: driven.days === 1 ? 'on 1 day' : `on ${driven.days} days`,
        },
      ]
    : [];
  if (!busiest || !first || !latest) return miles;
  return [
    {
      label: 'Visited',
      value: `${visited} of ${total}`,
      small: visited < total ? `${total - visited} to go` : 'Every one',
    },
    {
      label: 'Most in one day',
      value: String(busiest.names.length),
      small: shortDate(busiest.day),
    },
    {label: 'First visit', value: shortDate(first.day), small: joinNames(first.names)},
    {label: 'Latest visit', value: shortDate(latest.day), small: joinNames(latest.names)},
    ...(oldest ? [{label: 'Oldest so far', value: String(oldest.year), small: oldest.name}] : []),
    ...(newest ? [{label: 'Newest so far', value: String(newest.year), small: newest.name}] : []),
    ...miles,
  ];
}
// Central Ohio is Central, and a president goes by the last name. Two with the same one have their
// initials too
function shortGroups(names: readonly string[]): string[] {
  const words = names.map(n => n.replace(/ Ohio$/, '').split(' '));
  const lasts = words.map(w => w.at(-1)!);
  return words.map(w => {
    const last = w.at(-1)!;
    const shared = lasts.filter(x => x === last).length > 1;
    return shared ? [...w.slice(0, -1).map(x => `${x[0]}.`), last].join(' ') : last;
  });
}
// part: how much of the bar is filled, from 0 to 1
export type BarLine = {label: string; part: number; text: string};
export function barsOf({
  groups,
  years,
  driven,
}: Numbers): Record<'groups' | 'years' | 'miles', BarLine[]> {
  const most = Math.max(...years.map(y => y.visits));
  const farthest = Math.max(...driven.years.map(y => y.miles));
  const labels = shortGroups(groups.map(g => g.name));
  return {
    groups: groups.map(({seen, all}, i) => ({
      label: labels[i]!,
      part: seen / all,
      text: `${seen} of ${all}`,
    })),
    years: years.map(({year, visits}) => ({
      label: year,
      part: visits / most,
      text: String(visits),
    })),
    // one year is the same as the number above
    miles:
      driven.years.length < 2
        ? []
        : driven.years.map(({year, miles}) => ({
            label: year,
            part: miles / farthest,
            text: Math.round(miles).toLocaleString('en-US'),
          })),
  };
}

const COUNTS: Record<string, string> = {
  first: 'First courthouse',
  ten: 'Ten courthouses',
  quarter: 'A quarter of Ohio',
  half: 'Halfway',
  'three-quarters': 'Three quarters of Ohio',
};
const TITLES: Record<Badge['kind'], (b: Badge) => string> = {
  count: b => COUNTS[b.id] ?? `All ${b.of} courthouses`,
  region: b => `All of ${b.region}`,
  day: () => 'Five in one day',
  edges: () => 'The four edges of Ohio',
  old: () => 'Every one from before 1850',
  new: () => 'Every one built since 1950',
  photos: () => 'Photos at ten courthouses',
};
function howFar({kind, got, of, left}: Badge): string {
  if (kind === 'count') return `${of - got} to go`;
  if (kind === 'day') return got ? `Best so far: ${got}` : 'None yet';
  return left.length ? `Still to see: ${left.join(', ')}` : `${got} of ${of}`;
}
export const badgeSays = (b: Badge) => ({
  title: TITLES[b.kind](b),
  line: b.on ? shortDate(b.on) : howFar(b),
});
// the latest first, and then the ones that are still to come
export const badgesInOrder = (badges: readonly Badge[]): Badge[] =>
  badges.toSorted((a, b) => b.on.localeCompare(a.on));

export type PictureWords = {title: string; fact: string; date: string; name: string};
const FACTS: Partial<Record<Badge['kind'], (b: Badge, total: number) => string>> = {
  count: (b, total) => `${b.of} of ${total} courthouses`,
  day: b => `${b.got} courthouses`,
  edges: () => 'North, south, east and west',
  photos: b => `${b.of} courthouses`,
};
export const pictureSays = (b: Badge, total: number): PictureWords => ({
  title: TITLES[b.kind](b),
  fact: FACTS[b.kind]?.(b, total) ?? `${b.of} of ${b.of} courthouses`,
  date: shortDate(b.on),
  name: `ohio-courthouses-${b.id}.png`,
});
