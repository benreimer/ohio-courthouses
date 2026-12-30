// The packages the app is built and tested with never change by themselves, only
// when someone changes a file here.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = f => {
  try {
    return fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  } catch {
    return '';
  }
};
const {dependencies, devDependencies} = JSON.parse(read('package.json'));
const asked = {...dependencies, ...devDependencies};
const {packages = {}} = JSON.parse(read('package-lock.json') || '{}');
const workflow = read('.github/workflows/tests.yml');
const updates = read('.github/dependabot.yml');

test('package.json names one exact version of each package', () => {
  for (const [name, version] of Object.entries(asked))
    assert.match(version, /^\d+\.\d+\.\d+$/, name);
});
test('the lock file has every package that was asked for, in that version', () => {
  assert.deepEqual({...packages['']?.dependencies, ...packages['']?.devDependencies}, asked);
  for (const [name, version] of Object.entries(asked))
    assert.equal(packages[`node_modules/${name}`]?.version, version, name);
});
test('the lock file knows what is in every package, and they all come from npm itself', () => {
  const others = Object.entries(packages).filter(([name]) => name);
  assert.ok(others.length > Object.keys(asked).length, 'it lists the packages those rely on too');
  for (const [name, {resolved, integrity}] of others) {
    assert.match(resolved ?? '', /^https:\/\/registry\.npmjs\.org\//, name);
    assert.match(integrity ?? '', /^sha512-/, name);
  }
});
test('the lock file works on any computer, not only the kind it was made on', () => {
  for (const kind of ['linux-x64', 'linux-arm64', 'darwin-arm64', 'win32-x64'])
    assert.ok(packages[`node_modules/@esbuild/${kind}`], kind);
});
test('GitHub installs what the lock file says, and nothing newer', () => {
  const installs = workflow.match(/\bnpm (ci|i|install|add|update)\b.*/g);
  assert.deepEqual(installs, ['npm ci', 'npm ci']);
});
test('Dependabot suggests newer versions, so locked ones are not forgotten', () => {
  assert.match(updates, /package-ecosystem: npm\n\s+directory: \/\n/);
});
test('Dependabot leaves out a TypeScript that ESLint cannot read yet', () => {
  const [, first] =
    packages['node_modules/typescript-eslint'].peerDependencies.typescript.split('<');
  assert.ok(
    updates.includes(`- dependency-name: typescript\n        versions: ['>=${first}']`),
    first,
  );
});
