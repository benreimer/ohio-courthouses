// The list of every kind of backup, and what has to happen when a backup changes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {FORMAT, KINDS, upToDate, writeBackup} from '../../app/backup/backupKinds.ts';
import {newSavedTrip} from '../../app/trips/savedTrips.ts';
import {tripForBackup} from '../../app/backup/tripBackup.ts';
import {sitesWithVisits, makeVisit} from '../../app/places/visits.ts';
import {readZip} from '../../app/backup/zip.ts';
import {bytesOf, fingerprint, SAMPLES, savedFile} from '../backups/samples.js';
import {realSites} from './made-up.js';

const app = f => fs.readFileSync(new URL(`../../app/${f}`, import.meta.url), 'utf8');
const sites = realSites();
const byId = new Map(sites.map(s => [s.id, s]));
const towns = JSON.parse(app('public/towns.json'));
const textOf = bytes => JSON.parse(new TextDecoder().decode(bytes));
const HOW = 'README.md has the steps, under "When a backup has to change"';

test('every kind of backup has a sample, in the same order, and the last format is written', () => {
  assert.deepEqual(
    KINDS.map(k => k.sample),
    SAMPLES.map(s => s.file),
    `the list and tests/backups go together. ${HOW}`,
  );
  const formats = KINDS.map(k => k.format);
  assert.deepEqual(
    formats,
    [...formats].sort((a, b) => a - b),
  );
  assert.deepEqual(
    [...new Set(formats)],
    [...Array(FORMAT)].map((_, i) => i + 1),
    'none missing',
  );
  for (const {format, sample} of KINDS) {
    const bytes = new Uint8Array(bytesOf({file: sample}));
    const said = textOf(bytes[0] === 0x50 ? readZip(bytes.buffer).get('visits.json') : bytes);
    assert.equal(said.format, format, sample);
  }
});
test('each older format becomes the next one, and the newest stays as it is', () => {
  for (let format = 1; format < FORMAT; format++)
    assert.equal(KINDS.filter(k => k.format === format && k.next).length, 1, `format ${format}`);
  assert.equal(KINDS.filter(k => k.format === FORMAT && k.next).length, 0);
  const entry = {place: '39001', visitedOn: '2026-01-02', somethingElse: 1};
  assert.equal(upToDate(entry, FORMAT), entry);
});

/* ---------- the alarm ---------- */
// The app writes the newest samples again, from what the version that made them had saved. The
// words about a building may differ, because an address can be put right.
const PLACE = ['county', 'address', 'name'];
const comparable = files =>
  files.map(([name, bytes]) =>
    name === 'visits.json'
      ? [
          name,
          JSON.parse(JSON.stringify(textOf(bytes)), (k, v) => (PLACE.includes(k) ? typeof v : v)),
        ]
      : [name, fingerprint(bytes)],
  );
for (const {sample} of KINDS.filter(k => k.format === FORMAT))
  test(`a backup is still what it was when ${sample} was made`, () => {
    const {owner, visits, trips, drives} = JSON.parse(bytesOf({file: savedFile({file: sample})}));
    const zip = readZip(new Uint8Array(bytesOf({file: sample})).buffer);
    const saved = new Map(visits.map(({id, ...v}) => [id, v]));
    const pictures = new Map(
      [...zip].flatMap(([name, bytes]) => {
        const id = name.match(/(p-[\w-]+)\.jpg$/)?.[1];
        return id ? [[id, bytes]] : [];
      }),
    );
    const now = writeBackup(
      owner,
      textOf(zip.get('visits.json')).madeAt,
      sitesWithVisits(sites, saved).map(x => ({
        ...x,
        photos: (x.v?.photoIds ?? []).map(id => ({id, bytes: pictures.get(id) ?? null})),
      })),
      trips.map(t => tripForBackup(t, {towns, byId})),
      drives,
    );
    assert.deepEqual(
      comparable(now),
      comparable([...zip]),
      `A backup is no longer what it was. If an older version would lose something in it, this is a new format. ${HOW}`,
    );
  });

test('a backup holds everything a visit says', () => {
  assert.deepEqual(
    Object.keys(makeVisit('2026-01-02')),
    ['visitedOn', 'notes', 'photoIds', 'updatedAt'],
    `A visit says something new, and backups leave it out until a new format has it. ${HOW}`,
  );
});

test('a backup holds everything a saved trip says, apart from when it last changed here', () => {
  const [from, name, places] = ['39001', 'Spring loop', []];
  const stops = [['39001', 1, 2]];
  const says = trip => Object.keys(newSavedTrip({trip, from, name, places})).sort();
  const loop = says({id: 'x', name, stops, hours: [1, 2], days: 3});
  const oneWay = says({id: 'x', name, stops, way: {}});
  const always = ['already', 'from', 'id', 'name', 'savedAt', 'stops', 'updatedAt'];
  assert.deepEqual(
    [loop, oneWay],
    [[...always, 'days', 'hours'].sort(), [...always, 'way']],
    `A saved trip says something new, and backups leave it out until a new format has it. ${HOW}`,
  );
});

test('a backup holds everything the miles of a day say', async () => {
  const {cleanDrives} = await import('../../app/trips/drives.ts');
  const [day] = cleanDrives([{day: '2026-01-02', miles: 5, more: 1}]).values();
  assert.deepEqual(
    Object.keys(day),
    ['day', 'miles', 'updatedAt'],
    `The miles say something new, and backups leave it out until a new format has it. ${HOW}`,
  );
});

/* ---------- the freeze ---------- */
// Formats that are finished, by what is in their file apart from spaces, line breaks and the
// folders that other files are in.
const FINISHED = {
  'backupFormat1.ts': '2609246c40acc8f7030e9aaf7fff9aeb028664eb0cc95fc207eabd473f31c629',
  'backupFormat2.ts': '33902fc99900f67d0fd347136be685596026e218254472f64863c8c75244f462',
  'backupFormat3.ts': '62fa85b49ec11d08fc069efdb34ac38fed66cc9fc18140775eec0c21c462aee5',
};
test('a finished format never changes: people may still have files like it', () => {
  const now = Object.fromEntries(
    [...Array(FORMAT - 1)]
      .map((_, i) => `backupFormat${i + 1}.ts`)
      .map(f => [f, app(`backup/${f}`).replace(/ from '[./\w]*\//g, " from './")])
      .map(([f, text]) => [f, fingerprint(text.replace(/\s+/g, ''))]),
  );
  assert.deepEqual(
    now,
    FINISHED,
    `Put back a format that was finished before, and change the newest one instead. One that has just been finished belongs in FINISHED. ${HOW}`,
  );
});
