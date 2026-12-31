// Builds the version people have now into live/, so the tests can check that it and this one read
// each other's backups. "npm run live" runs it, and it takes about a second.
//   LIVE=<commit>   which one that is, if it isn't the newest on main with another version number
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
const version = text => text.match(/VERSION = '([^']+)'/)[1];
const here = version(fs.readFileSync(path.join(root, 'app/sw.js'), 'utf8'));

// On main itself the newest commit is this version, so it goes back to the one before
const commit =
  process.env.LIVE ||
  git('log', '--format=%H', '-200', 'origin/main')
    .split('\n')
    .find(c => version(git('show', `${c}:app/sw.js`)) !== here);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
execFileSync('tar', ['-x', '-C', dir], {
  cwd: root,
  input: execFileSync('git', ['archive', commit], {cwd: root, maxBuffer: 1e9}),
});
// it is built with the packages it was published with
const lock = d => fs.readFileSync(path.join(d, 'package-lock.json'), 'utf8');
if (lock(dir) === lock(root))
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
else execFileSync('npm', ['ci'], {cwd: dir, stdio: 'inherit'});
execFileSync('node', ['build.mjs'], {cwd: dir, stdio: 'inherit'});
fs.rmSync(path.join(root, 'live'), {recursive: true, force: true});
fs.cpSync(path.join(dir, 'dist'), path.join(root, 'live'), {recursive: true});
fs.rmSync(dir, {recursive: true, force: true});
const live = version(fs.readFileSync(path.join(root, 'live/sw.js'), 'utf8'));
console.log(`live/ has ${live}, from ${commit.slice(0, 7)}. This is ${here}`);
