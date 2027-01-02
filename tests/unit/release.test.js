// Mistakes that would break an update on people's phones, or put something
// private in this public repository.
import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import {make} from '../../build.mjs';
import {CHANGES} from '../../app/updates/changes.ts';
import {fingerprint, SAMPLES} from '../backups/samples.js';
const root = fileURLToPath(new URL('../../', import.meta.url));
const app = path.join(root, 'app');
const out = await make(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'built-')), 'site'));
after(() => fs.rmSync(path.dirname(out), {recursive: true}));
const read = f => fs.readFileSync(path.join(out, f), 'utf8');
const page = read('index.html');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));
const source = fs.readFileSync(path.join(app, 'main.js'), 'utf8');
const kept = JSON.parse(
  sw
    .match(/const FILES = (\[[^\]]+\])/)[1]
    .replace(/'/g, '"')
    .replace(/,\s*\]/, ']'),
);

test('the version is three numbers, such as 0.0.8, and the same in both places', () => {
  const version = sw.match(/const VERSION = '([^']+)'/)[1];
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(page.match(/name="app-version" content="([^"]+)"/)[1], version);
});
test('every file the app needs is kept for use with no signal', () => {
  for (const f of kept)
    assert.ok(f === './' || fs.existsSync(path.join(out, f)), `${f} is listed but missing`);
  const needs = [
    ...source.matchAll(/get\('([^']+)'\)/g),
    ...page.matchAll(/<(?:link|script)[^>]+(?:href|src)="(?!https?:)([^"]+)"/g),
  ]
    .map(m => m[1])
    .concat(manifest.icons.map(i => i.src));
  assert.ok(needs.length >= 9);
  for (const f of needs) assert.ok(kept.includes(f), `${f} would be missing with no signal`);
  assert.deepEqual(
    fs.readdirSync(out).filter(f => !['index.html', 'sw.js'].includes(f) && !kept.includes(f)),
    [],
  );
});
test('the script is named after what is in it, so an old one can never run with a new page', async () => {
  const [, name] = page.match(/<script type="module" src="(main-[0-9a-f]{10}\.js)"><\/script>/);
  const js = read(name);
  assert.equal(page.match(/<script/g).length, 1);
  assert.ok(kept.includes(name));
  assert.equal(name, `main-${createHash('sha256').update(js).digest('hex').slice(0, 10)}.js`);
  assert.doesNotMatch(js, /\bfrom ?"[\w.@/]|\bimport\(|process\.env/, 'nothing is left to load');
  assert.match(js, /Tap a county to log your first one/);
  assert.doesNotMatch(page + sw, /["']main\.js/, 'no page or list still has the plain name');
  assert.equal(
    fs.existsSync(path.join(await make(path.join(path.dirname(out), 'again')), name)),
    true,
    'the same source gives the same name',
  );
});
test('phones get the notes of the last five versions, and the older ones stay in the repository', () => {
  assert.ok(CHANGES.length > 20, 'none was thrown away');
  const js = read(page.match(/src="(main-[0-9a-f]{10}\.js)"/)[1]);
  const there = CHANGES.filter(c => c.notes.every(n => js.includes(n))).map(c => c.version);
  assert.deepEqual(
    there,
    CHANGES.slice(0, 5).map(c => c.version),
  );
  const parts = CHANGES.slice(5).flatMap(c => c.notes);
  assert.deepEqual(
    parts.filter(n => js.includes(n)),
    [],
  );
});
test('GitHub publishes the files it tested, and only if every test passed', () => {
  const jobs = Object.fromEntries(
    fs
      .readFileSync(path.join(root, '.github/workflows/tests.yml'), 'utf8')
      .split(/^jobs:$/m)[1]
      .split(/^ {2}(?=\w+:$)/m)
      .slice(1)
      .map(j => [j.match(/^\w+/)[0], j]),
  );
  assert.deepEqual(Object.keys(jobs), ['build', 'tests', 'publish']);
  assert.match(
    jobs.build,
    /npm run types[\s\S]*npm run test:unit[\s\S]*npm run build[\s\S]*upload-artifact@[\s\S]*name: site, path: dist/,
  );
  assert.match(jobs.tests, /needs: build\n[\s\S]*download-artifact@[\s\S]*name: site, path: dist/);
  assert.doesNotMatch(jobs.tests, /npm run build|npm test/);
  assert.doesNotMatch(jobs.build + jobs.tests, /continue-on-error|deploy-pages/);
  assert.match(jobs.publish, /needs: tests\n {4}if: github\.ref == 'refs\/heads\/main'/);
  assert.match(
    jobs.publish,
    /download-artifact@[\s\S]*name: site, path: dist[\s\S]*upload-pages-artifact@[\s\S]*path: dist[\s\S]*deploy-pages@/,
  );
  assert.doesNotMatch(jobs.publish, /checkout|npm|always\(\)/);
});
// 114 KB in 1.3.10 and 129 KB in 1.11.2. The limit was 130 until January 1, 2027. The rest is room
// for the IDs of the buildings, the next React, about 8 KB more, and a few features
test('the download stays small, so the app keeps opening quickly', () => {
  const kb =
    kept
      .map(f => (f === './' ? 'index.html' : f))
      .filter(f => !f.endsWith('.png'))
      .reduce((t, f) => t + gzipSync(fs.readFileSync(path.join(out, f))).length, 0) / 1000;
  assert.ok(
    kb < 150,
    `${kb.toFixed(0)} KB compressed. If the extra is worth it, raise this limit on purpose`,
  );
});
test('the app stays at one address, so saved visits stay with it', () => {
  assert.deepEqual(
    [manifest.start_url, manifest.scope, manifest.id, manifest.display],
    ['./', './', './', 'standalone'],
  );
});

const files = (function walk(d) {
  return fs
    .readdirSync(d, {withFileTypes: true})
    .flatMap(e =>
      ['.git', 'node_modules', 'dist', 'live'].includes(e.name)
        ? []
        : e.isDirectory()
          ? walk(path.join(d, e.name))
          : [path.join(d, e.name)],
    );
})(root);
const texts = files
  .filter(f => !/\.(png|jpg)$/.test(f))
  .map(f => [path.relative(root, f), fs.readFileSync(f, 'utf8')]);
const never = (what, pattern) =>
  test(`nothing private is here: ${what}`, () => {
    for (const [f, t] of texts) {
      const m = t.match(pattern);
      assert.equal(m, null, m && `${f}: ${m[0].slice(0, 12)}`);
    }
  });
never('email addresses', /[\w.+-]+@(?!v\d)[\w-]+\.(com|net|org|edu|gov|me|io)\b/i);
never('phone numbers', /(?<![\d.-])\(?[2-9]\d\d\)?[ .-]\d{3}[ .-]\d{4}(?![\d.])/);
never(
  'keys and passwords',
  /-{5}BEGIN|\b(gh[pousr]_|github_pat_|sk-|AKIA|AIza|xox[abp]-)[\w-]{10,}|\b(password|passwd|secret|api_?key|token)\b\s*[:=]\s*['"][^'"]+['"]/i,
);
test('nothing private is here: backup files', () => {
  // The made-up samples are the only ones. Each is known by its fingerprint, not by its name, so
  // nobody's real backup can take the place of one.
  const samples = SAMPLES.map(s => s.fingerprint);
  assert.deepEqual(
    files
      .filter(f => /courthouse-(visits|backup)|\.(zip|csv)$/i.test(path.basename(f)))
      .filter(f => !samples.includes(fingerprint(fs.readFileSync(f))))
      .map(f => path.relative(root, f)),
    [],
  );
});
test('nothing private is here: tests only use public places as a location', () => {
  // Statehouse, Delaware, Cleveland, Findlay, and the towns and courthouses in the app
  const list = f => JSON.parse(fs.readFileSync(path.join(app, 'public', f), 'utf8'));
  const allowed = [
    '39.9612,-82.9988',
    '40.3,-83.07',
    '41.4993,-81.6944',
    '41.04,-83.65',
    ...list('towns.json').map(([, lat, lng]) => `${lat},${lng}`),
    ...[...list('courthouses.json'), ...list('presidential.json')].map(c => c.main.at.join()),
  ];
  for (const [f, t] of texts.filter(([f]) => f.startsWith('tests')))
    for (const m of t.matchAll(/\b(3[89]|4[0-2])\.(\d{2,})\D{1,20}-(8[0-5]\.\d{2,})/g))
      assert.ok(
        allowed.includes(`${+`${m[1]}.${m[2]}`},${-m[3]}`),
        `${f} has the location ${m[0]}`,
      );
});
// The miles, minutes and order in these files come from their roads, and this repository is public
test('OpenStreetMap is credited, with its license, wherever its data is published', () => {
  const text = f => fs.readFileSync(path.join(root, f), 'utf8');
  for (const f of ['README.md', 'data/trips.txt']) {
    assert.match(text(f), /OpenStreetMap/, f);
    assert.match(text(f), /https:\/\/www\.openstreetmap\.org\/copyright/, f);
    assert.match(text(f), /Open Database License/, f);
    assert.match(text(f), /https:\/\/opendatacommons\.org\/licenses\/odbl\//, f);
  }
});
