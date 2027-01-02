import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {makeZip, readZip} from '../../app/backup/zip.ts';
import {bytes} from './made-up.js';
const files = [
  ['visits.json', bytes('{"a":1}')],
  ['photos/Van-Wert-é.jpg', new Uint8Array(70000).map((_, i) => i * 7)],
  ['empty.txt', new Uint8Array(0)],
];
const made = await makeZip(files).arrayBuffer();

test('what goes in comes out', () => {
  assert.deepEqual(
    [...readZip(made)].map(([n, b]) => [n, b.length]),
    files.map(([n, b]) => [n, b.length]),
  );
  for (const [n, b] of files) assert.deepEqual(readZip(made).get(n), b, n);
  assert.equal(readZip(new Uint8Array([80, 75, 5, 6, ...Array(18).fill(0)]).buffer).size, 0);
});
test(
  'other programs can open it',
  {skip: spawnSync('unzip', ['-v']).error && 'unzip is not installed'},
  () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zip-')), 'a.zip');
    fs.writeFileSync(f, Buffer.from(made));
    assert.match(execFileSync('unzip', ['-t', f], {encoding: 'utf8'}), /No errors detected/);
  },
);
test('a damaged or cut-off file is refused', () => {
  const bad = new Uint8Array(made).slice();
  bad[200] ^= 255;
  assert.throws(() => readZip(bad.buffer), /damaged/);
  assert.throws(() => readZip(made.slice(0, made.byteLength - 60)), /not a ZIP/);
  assert.throws(() => readZip(new ArrayBuffer(5)), /not a ZIP/);
});
test('a compressed ZIP is refused, not misread', () => {
  const z = new Uint8Array(made).slice();
  const v = new DataView(z.buffer);
  const at = v.getUint32(z.length - 6, true);
  v.setUint16(at + 10, 8, true);
  assert.throws(() => readZip(z.buffer), /compressed/);
});
