// Mistakes that would break an update on people's phones, or put something private in this public repository.
import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import {make} from '../../build.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), app = path.join(root, 'app'), out = await make(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'built-')), 'site'));
after(() => fs.rmSync(path.dirname(out), {recursive: true}));
const read = f => fs.readFileSync(path.join(out, f), 'utf8'), page = read('index.html'), sw = read('sw.js'), manifest = JSON.parse(read('manifest.webmanifest')), source = fs.readFileSync(path.join(app, 'main.js'), 'utf8');
const kept = JSON.parse(sw.match(/const FILES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));

test('the version is the same in both places', () => {
  assert.equal(page.match(/name="app-version" content="([^"]+)"/)[1], sw.match(/const VERSION = '([^']+)'/)[1]);
});
test('every file the app needs is kept for use with no signal', () => {
  for (const f of kept) assert.ok(f === './' || fs.existsSync(path.join(out, f)), `${f} is listed but missing`);
  const needs = [...source.matchAll(/get\('([^']+)'\)/g), ...page.matchAll(/<link[^>]+href="(?!https?:)([^"]+)"/g)].map(m => m[1]).concat(manifest.icons.map(i => i.src));
  assert.ok(needs.length >= 8); for (const f of needs) assert.ok(kept.includes(f), `${f} would be missing with no signal`);
  assert.deepEqual(fs.readdirSync(out).filter(f => !['index.html', 'sw.js'].includes(f) && !kept.includes(f)), []);
});
test('the script is inside the page, whole, so an old one can never run with a new page', () => {
  const scripts = [...page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]; assert.equal(scripts.length, 1); assert.equal(scripts[0][1], ' type="module"');
  const js = scripts[0][2]; assert.ok(js.length > 150000, 'React and the app are both in it'); assert.doesNotMatch(js, /\bfrom ?"|\bimport\(|process\.env/, 'nothing is left to load'); assert.match(js, /Tap a county to log your first one/);
});
test('the app stays at one address, so saved visits stay with it', () => {
  assert.deepEqual([manifest.start_url, manifest.scope, manifest.id, manifest.display], ['./', './', './', 'standalone']);
});

const files = (function walk(d) { return fs.readdirSync(d, {withFileTypes: true}).flatMap(e => ['.git', 'node_modules', 'dist'].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); })(root);
const texts = files.filter(f => !/\.(png|jpg)$/.test(f)).map(f => [path.relative(root, f), fs.readFileSync(f, 'utf8')]);
const never = (what, pattern) => test(`nothing private is here: ${what}`, () => { for (const [f, t] of texts) { const m = t.match(pattern); assert.equal(m, null, m && `${f}: ${m[0].slice(0, 12)}`); } });
never('email addresses', /[\w.+-]+@(?!v\d)[\w-]+\.(com|net|org|edu|gov|me|io)\b/i);
never('phone numbers', /(?<![\d.-])\(?[2-9]\d\d\)?[ .-]\d{3}[ .-]\d{4}(?![\d.])/);
never('keys and passwords', /-{5}BEGIN|\b(gh[pousr]_|github_pat_|sk-|AKIA|AIza|xox[abp]-)[\w-]{10,}|\b(password|passwd|secret|api_?key|token)\b\s*[:=]\s*['"][^'"]+['"]/i);
test('nothing private is here: backup files', () => {
  assert.deepEqual(files.map(f => path.basename(f)).filter(f => /courthouse-(visits|backup)|\.(zip|csv)$/i.test(f)), []);
});
test('nothing private is here: tests only use public places as a location', () => {
  const allowed = ['39.9612,-82.9988', '40.3,-83.07', '41.4993,-81.6944', '41.04,-83.65'];   // Statehouse, Delaware, Cleveland, Findlay
  for (const [f, t] of texts.filter(([f]) => f.startsWith('tests')))
    for (const m of t.matchAll(/\b(3[89]|4[0-2])\.(\d{2,})\D{1,20}-(8[0-5]\.\d{2,})/g)) assert.ok(allowed.includes(`${+`${m[1]}.${m[2]}`},${-m[3]}`), `${f} has the location ${m[0]}`);
});
