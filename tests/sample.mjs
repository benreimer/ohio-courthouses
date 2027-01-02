// Writes a new sample backup the way the app does now, and prints its line for samples.js.
//   npm run sample -- 3-normal
// First make tests/backups/3-normal.saved.json: a copy of the newest one, with whatever is new
// added to its visits, its trips or its miles. The photos come from the samples that are already
// there, and a photo that a visit lists and "photos" doesn't is one the phone has lost.
import fs from 'node:fs';
import {writeBackup} from '../app/backup/backupKinds.ts';
import {tripForBackup} from '../app/backup/tripBackup.ts';
import {courthousesOf, presidentialOf} from '../app/places/sites.ts';
import {makeVisit, sitesWithVisits} from '../app/places/visits.ts';
import {makeZip, readZip} from '../app/backup/zip.ts';
import {bytesOf, fingerprint, folder, SAMPLES} from './backups/samples.js';

const name = process.argv[2] ?? '';
const saved = new URL(`${name}.saved.json`, folder);
const file = new URL(`${name}.zip`, folder);
if (!fs.existsSync(saved)) throw new Error(`make ${name}.saved.json first`);
if (fs.existsSync(file))
  throw new Error(`${name}.zip is there already, and a sample never changes`);
const {owner, visits, photos, trips, drives} = JSON.parse(fs.readFileSync(saved, 'utf8'));
const app = f =>
  JSON.parse(fs.readFileSync(new URL(`../app/public/${f}`, import.meta.url), 'utf8'));
const sites = [
  ...courthousesOf(app('counties.json'), app('courthouses.json')),
  ...presidentialOf(app('counties.json'), app('presidential.json')),
];
const byId = new Map(sites.map(s => [s.id, s]));

const pictures = new Map(
  SAMPLES.filter(s => s.file.endsWith('.zip')).flatMap(s =>
    [...readZip(new Uint8Array(bytesOf(s)).buffer)].flatMap(([path, bytes]) => {
      const id = path.match(/(p-[\w-]+)\.jpg$/)?.[1];
      return id ? [[id, bytes]] : [];
    }),
  ),
);
const all = new Map(visits.map(({id, visitedOn, ...v}) => [id, makeVisit(visitedOn, v)]));
const zip = makeZip(
  writeBackup(
    owner,
    '2026-11-05T16:00:00.000Z',
    sitesWithVisits(sites, all).map(x => ({
      ...x,
      photos: (x.v?.photoIds ?? []).map(id => ({
        id,
        bytes: id in photos ? pictures.get(id) : null,
      })),
    })),
    trips.map(t => tripForBackup(t, {towns: app('towns.json'), byId})),
    drives,
  ),
);
const bytes = new Uint8Array(await zip.arrayBuffer());
fs.writeFileSync(file, bytes);
const version = fs
  .readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8')
  .match(/VERSION = '([^']+)'/)[1];
const missing = [...all.values()].flatMap(v => v.photoIds).filter(id => !(id in photos)).length;
console.log(`Add this to the end of SAMPLES in tests/backups/samples.js, and its name to .gitignore:
  {
    file: '${name}.zip',
    madeBy: '${version}',
    missing: ${missing},
    fingerprint: '${fingerprint(bytes)}',
    saved: '${fingerprint(fs.readFileSync(saved))}',
  },`);
