// Format 2: a ZIP with visits.json, and the photos next to it. The newest one, so writing it is in
// here too. Whoever adds a format 3 moves the writing there, and leaves only what one looks like.
import {fullAddress} from './directions.ts';
import type {Logged, ToBackUp} from './types.ts';

export type Entry2 = {
  fips: string;
  county: string; // for people, down to the address. The app goes by fips
  courthouse: string;
  address: string;
  visitedOn: string | null; // null: only the second building was seen
  notes: string;
  updatedAt: string;
  photos: {id: string; file?: string}[]; // no file: the phone has lost it. Since 1.3.5
  secondBuilding?: {name: string; address: string; seenOn: string | null; updatedAt: string};
};

// a name people can read when they open the ZIP themselves
const photoFile = ({c, v}: Logged, id: string) =>
  `photos/${c.county.replace(/ /g, '-')}-${v?.visitedOn}-${id}.jpg`;
const entry = (x: ToBackUp): Entry2 => ({
  fips: x.c.fips,
  county: x.c.county,
  courthouse: x.c.main.name,
  address: fullAddress(x.c.main),
  visitedOn: x.v?.visitedOn ?? null,
  notes: x.v?.notes ?? '',
  updatedAt: x.v?.updatedAt ?? '',
  photos: x.photos.map(({id, bytes}) => (bytes ? {id, file: photoFile(x, id)} : {id})),
  ...(x.c.also?.[0]
    ? {
        secondBuilding: {
          name: x.c.also[0].name,
          address: fullAddress(x.c.also[0]),
          seenOn: x.w?.visitedOn ?? null,
          updatedAt: x.w?.updatedAt ?? '',
        },
      }
    : {}),
});
// the files that go in the ZIP
export const writeFormat2 = (
  owner: string,
  madeAt: string,
  visits: readonly ToBackUp[],
): [name: string, bytes: Uint8Array<ArrayBuffer>][] => [
  [
    'visits.json',
    new TextEncoder().encode(
      JSON.stringify(
        {from: 'Ohio courthouses', format: 2, owner, madeAt, visits: visits.map(entry)},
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
