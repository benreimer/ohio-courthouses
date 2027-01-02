// Format 4: a visit says which place it is to, whatever kind of place that is, and the miles driven
// are in it. Since 1.14.0. The newest one, so writing it is in here too. Whoever adds a format 5
// moves the writing there, and leaves only what one looks like.
import {fullAddress} from '../places/directions.ts';
import {nameOf} from '../places/lists.ts';
import type {DayMiles, Logged, ToBackUp} from '../shared/types.ts';

export type Entry4 = {
  place: string;
  name: string; // for people, down to the address. The app goes by place
  county: string;
  address: string;
  visitedOn: string | null; // null: only the second building was seen
  notes: string;
  updatedAt: string;
  photos: {id: string; file?: string}[]; // no file: the phone has lost it
  secondBuilding?: {name: string; address: string; seenOn: string | null; updatedAt: string};
};
// where a trip starts or ends. spot: not a town but someone's own place, so this is only the
// closest one, and the drive between it and the stop next to it is rounded
type End4 = {lat: number; lng: number; town: string; spot: boolean};
export type Trip4 = {
  id: string;
  name: string;
  savedAt: string;
  from: string; // the stop it starts at
  already: string[]; // stops visited earlier on the day it was saved
  stops: [place: string, milesToNext: number, minutesToNext: number][];
} & (
  | {hours: [low: number, high: number]; days?: number} // a loop
  | {
      // one way
      way: {
        from: End4;
        to: End4;
        first: [miles: number, minutes: number]; // to the first stop
        line: readonly (readonly [lat: number, lng: number])[];
      };
    }
);
export type Miles4 = DayMiles;

// a name people can read when they open the ZIP themselves
const photoFile = ({site, v}: Logged, id: string) =>
  `photos/${nameOf(site).replace(/[^A-Za-z0-9]+/g, '-')}-${v?.visitedOn}-${id}.jpg`;
const entry = ({site, ...x}: ToBackUp): Entry4 => ({
  place: site.id,
  name: site.main.name,
  county: site.county,
  address: fullAddress(site.main),
  visitedOn: x.v?.visitedOn ?? null,
  notes: x.v?.notes ?? '',
  updatedAt: x.v?.updatedAt ?? '',
  photos: x.photos.map(({id, bytes}) => (bytes ? {id, file: photoFile({site, ...x}, id)} : {id})),
  ...(site.also?.[0]
    ? {
        secondBuilding: {
          name: site.also[0].name,
          address: fullAddress(site.also[0]),
          seenOn: x.w?.visitedOn ?? null,
          updatedAt: x.w?.updatedAt ?? '',
        },
      }
    : {}),
});
// the files that go in the ZIP. trips: from tripBackup.ts, which leaves out what is private
export const writeFormat4 = (
  owner: string,
  madeAt: string,
  visits: readonly ToBackUp[],
  trips: readonly Trip4[],
  drives: readonly Miles4[],
): [name: string, bytes: Uint8Array<ArrayBuffer>][] => [
  [
    'visits.json',
    new TextEncoder().encode(
      JSON.stringify(
        {
          from: 'Ohio courthouses',
          format: 4,
          owner,
          madeAt,
          visits: visits.map(entry),
          trips,
          drives,
        },
        null,
        2,
      ),
    ),
  ],
  ...visits.flatMap(x =>
    x.photos.flatMap(({id, bytes}): [string, Uint8Array<ArrayBuffer>][] =>
      bytes ? [[photoFile(x, id), bytes]] : [],
    ),
  ),
];
