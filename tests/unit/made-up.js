// Made-up counties, visits and backup files for the unit tests.
import {makeZip} from '../../app/zip.ts';
import {readBackup} from '../../app/backup.ts';
import {makeVisit} from '../../app/visits.ts';

const building = (name, city) => ({
  name,
  street: '1 Main St',
  city,
  zip: '43000',
  built: '1900',
  at: [40, -83],
});
export const adams = {
  fips: '39001',
  county: 'Adams',
  seat: 'West Union',
  main: building('Adams County Courthouse', 'West Union'),
};
export const delaware = {
  fips: '39041',
  county: 'Delaware',
  seat: 'Delaware',
  main: building('Delaware County Courthouse', 'Delaware'),
  also: [
    {
      name: 'Current courthouse',
      street: '2 Main St',
      city: 'Delaware',
      zip: '43001',
      use: 'Courts',
    },
  ],
};
export const vanWert = {
  fips: '39161',
  county: 'Van Wert',
  seat: 'Van Wert',
  main: building('Van Wert County Courthouse', 'Van Wert'),
};
export const counties = [adams, delaware, vanWert];
export const by = new Map(counties.map(c => [c.fips, c]));

// a place that many miles away
export const north = ([lat, lng], miles) => [lat + miles / ((3958.8 * Math.PI) / 180), lng];

export const early = '2026-01-01T10:00:00.000Z';
export const late = '2026-02-01T10:00:00.000Z';
export const me = 'u-0123456789abcdef';
export const jpeg = (...rest) => new Uint8Array([0xff, 0xd8, 0xff, ...rest]);
export const visit = (day, notes = '', photoIds = [], updatedAt = early) =>
  makeVisit(day, {notes, photoIds, updatedAt});
export const bytes = x => new TextEncoder().encode(typeof x === 'string' ? x : JSON.stringify(x));
export const zipped = files => makeZip(files).arrayBuffer();

// A backup in format 2, as the app would read it. files: {name in the ZIP: bytes}
export const file = async (visits, files = {}, owner = me) =>
  readBackup(
    await zipped([['visits.json', bytes({format: 2, owner, visits})], ...Object.entries(files)]),
  );
// the same without photos, and without the ZIP around it, so a test doesn't have to wait for one
export const plainFile = visits => readBackup(bytes({format: 2, visits}).buffer);
// and one from the version inside Claude
export const claudeFile = visits => readBackup(bytes({format: 1, visits}).buffer);

// Adams, Van Wert, Delaware, and back
export const loop = {
  id: 'oh-loop-test',
  name: 'Test loop',
  hours: [2, 3],
  stops: [
    ['39001', 60, 70],
    ['39161', 30, 41],
    ['39041', 25, 42],
  ],
};
// the same loop, saved by someone on January 5
export const saved = o => ({
  ...loop,
  id: 't-0123456789ab',
  name: 'Spring loop',
  from: '39001',
  savedAt: '2026-01-05T15:00:00.000Z',
  updatedAt: '2026-01-05T15:00:00.000Z',
  already: [],
  ...o,
});
