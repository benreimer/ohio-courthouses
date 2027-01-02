// Made-up places, visits and backup files for the unit tests.
import fs from 'node:fs';
import {ENTRIES} from '../../app/places/entries.ts';
import {sitesOf} from '../../app/places/sites.ts';
import {makeZip} from '../../app/backup/zip.ts';
import {readBackup} from '../../app/backup/backup.ts';
import {makeVisit} from '../../app/places/visits.ts';

const shipped = f =>
  JSON.parse(fs.readFileSync(new URL(`../../app/public/${f}`, import.meta.url), 'utf8'));
// everywhere there is to visit, and the 88 courthouses by themselves
export const realSites = () =>
  sitesOf(
    shipped('counties.json'),
    ENTRIES.map(({id, file}) => ({id, rows: shipped(file)})),
  );
export const realCourthouses = () => realSites().filter(s => s.on[0] === 'courthouse');
const building = (name, city) => ({
  name,
  street: '1 Main St',
  city,
  zip: '43000',
  built: '1900',
  at: [40, -83],
});
export const adams = {
  id: '39001',
  on: ['courthouse'],
  in: '39001',
  county: 'Adams',
  town: 'West Union',
  main: building('Adams County Courthouse', 'West Union'),
};
export const delaware = {
  id: '39041',
  on: ['courthouse'],
  in: '39041',
  county: 'Delaware',
  town: 'Delaware',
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
  id: '39161',
  on: ['courthouse'],
  in: '39161',
  county: 'Van Wert',
  town: 'Van Wert',
  main: building('Van Wert County Courthouse', 'Van Wert'),
};
// two presidential sites, in the same county as Adams
const about = president => ({
  president,
  text: 'It has a history.',
  open: 'Open all year.',
  web: 'https://example.org/',
});
export const home = {
  id: 'oh-test-home',
  on: ['presidential'],
  in: '39001',
  county: 'Adams',
  town: 'Manchester',
  main: {
    name: 'Test Home',
    street: '3 River St',
    city: 'Manchester',
    zip: '45144',
    google: 'ChIJ0000000000000000000000x',
    at: [38.7, -83.6],
  },
  about: about('Ulysses S. Grant'),
};
export const tomb = {
  ...home,
  id: 'oh-test-tomb',
  main: {...home.main, name: 'Test Tomb', street: '9 River St', at: [38.8, -83.6]},
  about: about('William McKinley'),
};
export const sites = [adams, delaware, vanWert];
// with the presidential ones
export const everywhere = [...sites, home, tomb];
export const byAll = new Map(everywhere.map(s => [s.id, s]));
export const by = new Map(sites.map(s => [s.id, s]));
// as they are on the map, which nothing but the map looks at
export const counties = sites.map(s => ({fips: s.in, county: s.county}));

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
