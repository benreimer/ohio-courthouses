// The tools that keep the code easy to read are set up, find what they should, and
// run before anything is published.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const read = f => fs.readFileSync(root + f, 'utf8');
const found = async (code, file) => {
  // what ESLint says about this code, as if it were in that file
  const {ESLint} = await import('eslint');
  const [{messages}] = await new ESLint({cwd: root}).lintText(code, {filePath: root + file});
  return messages.map(m => m.ruleId ?? m.message);
};

test('GitHub checks the style and the mistakes ESLint knows before it builds, and a warning counts', () => {
  const {scripts} = JSON.parse(read('package.json'));
  assert.equal(scripts.style, 'prettier --check .');
  assert.equal(scripts.lint, 'eslint . --max-warnings 0');
  assert.match(
    read('.github/workflows/tests.yml').split('\n  tests:\n')[0],
    /- run: npm run style\n\s+- run: npm run lint\n[\s\S]*- run: npm run build\n/,
  );
});
test("React's own rules are checked", async () => {
  assert.deepEqual(
    await found(
      "import {useState} from 'react';\nexport function A({on}: {on: boolean}) {\n  if (on) useState(0);\n  return null;\n}\n",
      'app/A.tsx',
    ),
    ['react-hooks/rules-of-hooks'],
  );
  assert.deepEqual(
    await found(
      "import {useEffect} from 'react';\nexport function A({say}: {say: () => void}) {\n  useEffect(() => say(), []);\n  return null;\n}\n",
      'app/A.tsx',
    ),
    ['react-hooks/exhaustive-deps'],
  );
});
test('a line that is too long is found, unless it is long because of a sentence people read', async () => {
  const long = 'word '.repeat(25).trim();
  assert.deepEqual(await found(`// ${long}\nexport const a = 1;\n`, 'app/a.ts'), [
    '@stylistic/max-len',
  ]);
  assert.deepEqual(await found(`export const a = 1; // ${long}\n`, 'tests/unit/a.test.js'), [
    '@stylistic/max-len',
  ]);
  assert.deepEqual(await found(`export const a = '${long}';\n`, 'app/a.ts'), []);
});
test('one line does not hold several steps', async () => {
  assert.deepEqual(await found('export const a = 1,\n  b = 2;\n', 'app/a.ts'), ['one-var']);
});
test('plain JavaScript is checked for names that do not exist, which TypeScript does elsewhere', async () => {
  assert.deepEqual(await found('nowhere();\n', 'app/main.js'), ['no-undef']);
  assert.deepEqual(await found('nowhere();\n', 'tests/unit/a.test.js'), ['no-undef']);
});
