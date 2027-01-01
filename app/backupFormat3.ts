// Format 3: format 2 with the saved trips next to the visits. Since 1.6.0. The newest one, so
// writing it is in here too. Whoever adds a format 4 moves the writing there, and leaves only what
// one looks like.
import {fullAddress} from './directions.ts';
import type {Logged, ToBackUp} from './types.ts';

export type Entry3 = {
  fips: string;
  county: string; // for people, down to the address. The app goes by fips
  courthouse: string;
  address: string;
  visitedOn: string | null; // null: only the second building was seen
  notes: string;
  updatedAt: string;
  photos: {id: string; file?: string}[]; // no file: the phone has lost it
  secondBuilding?: {name: string; address: string; seenOn: string | null; updatedAt: string};
};
// where a trip starts or ends. spot: not a town but someone's own place, so this is only the
// closest one, and the drive between it and the courthouse next to it is rounded
type End3 = {lat: number; lng: number; town: string; spot: boolean};
export type Trip3 = {
  id: string;
  name: string;
  savedAt: string;
  from: string; // the stop it starts at
  already: string[]; // stops visited earlier on the day it was saved
  stops: [fips: string, milesToNext: number, minutesToNext: number][];
} & (
  | {hours: [low: number, high: number]; days?: number} // a loop
  | {
      // one way
      way: {
        from: End3;
        to: End3;
        first: [miles: number, minutes: number]; // to the first stop
        line: readonly (readonly [lat: number, lng: number])[];
      };
    }
);

// a name people can read when they open the ZIP themselves
const photoFile = ({site, v}: Logged, id: string) =>
  `photos/${site.county.replace(/ /g, '-')}-${v?.visitedOn}-${id}.jpg`;
const entry = ({site, ...x}: ToBackUp): Entry3 => ({
  fips: site.id,
  county: site.county,
  courthouse: site.main.name,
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
export const writeFormat3 = (
  owner: string,
  madeAt: string,
  visits: readonly ToBackUp[],
  trips: readonly Trip3[],
): [name: string, bytes: Uint8Array<ArrayBuffer>][] => [
  [
    'visits.json',
    new TextEncoder().encode(
      JSON.stringify(
        {from: 'Ohio courthouses', format: 3, owner, madeAt, visits: visits.map(entry), trips},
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
