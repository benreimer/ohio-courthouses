// Mistakes that would break an update on people's phones, or put something private in this public repository.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), docs = path.join(root, 'docs'), read = f => fs.readFileSync(path.join(docs, f), 'utf8');
const page = read('index.html'), sw = read('sw.js'), manifest = JSON.parse(read('manifest.webmanifest')), logic = read('logic.js');
const kept = JSON.parse(sw.match(/const FILES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));

test('the version is the same in both places', () => {
  assert.equal(page.match(/name="app-version" content="([^"]+)"/)[1], sw.match(/const VERSION = '([^']+)'/)[1]);
});
test('every file the app needs is kept for use with no signal', () => {
  for (const f of kept) assert.ok(f === './' || fs.existsSync(path.join(docs, f)), `${f} is listed but missing`);
  const needs = [...(page + logic).matchAll(/from '\.\/([^']+)'/g), ...page.matchAll(/get\('([^']+)'\)/g), ...page.matchAll(/<link[^>]+href="(?!https?:)([^"]+)"/g)].map(m => m[1]).concat(manifest.icons.map(i => i.src));
  assert.ok(needs.length > 8); for (const f of needs) assert.ok(kept.includes(f), `${f} would be missing with no signal`);
  const shipped = fs.readdirSync(docs).filter(f => !['index.html', 'sw.js', '.nojekyll'].includes(f)); assert.deepEqual(shipped.filter(f => !kept.includes(f)), []);
});
test('the app stays at one address, so saved visits stay with it', () => {
  assert.deepEqual([manifest.start_url, manifest.scope, manifest.id, manifest.display], ['./', './', './', 'standalone']);
});

const files = (function walk(d) { return fs.readdirSync(d, {withFileTypes: true}).flatMap(e => ['.git', 'node_modules'].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); })(root);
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
