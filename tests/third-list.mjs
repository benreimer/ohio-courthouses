// A copy of the app with one more list in it, to see that a list is an entry and its places, and
// that nothing else in the app has to know about it. It is made the way the README says: an entry
// in entries.ts, a file of places, and that file's line in sw.js.
// Its places are made up, apart from one that is on the presidential list as well.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const about = text => ({president: '', text, open: 'Open all year.', web: 'https://example.org/'});
const place = (id, name, town, at, more) => ({
  id,
  town,
  main: {name, street: '1 Main St', city: town, zip: '43000', at},
  about: about(`${name} is only here to try the app with.`),
  ...more,
});
// both: on the presidential list too, so all it says here is which one. border: in no county
export const BRIDGES = {
  both: {id: 'oh-taft-home'},
  town: place('oh-test-bridge', 'Test Bridge', 'Ada', [40.768, -83.825], {in: '39065'}),
  border: place('oh-border-bridge', 'Border Bridge', 'Yellow Springs', [39.798, -83.892]),
};
const ENTRY = `
  {
    id: 'bridge',
    file: 'bridges.json',
    look: 'diamond',
    row: 'Bridge',
    grouped: null,
    badges: false,
    about: 'Each stop is a bridge.',
    words: {
      title: 'Bridges',
      one: 'bridge',
      many: 'bridges',
      each: 'Bridges',
      hint: "Tap a bridge once you've crossed it.",
      search: 'Search bridge or town',
      noMatch: 'No bridge or town matches',
      noVisits: 'No visits yet. Tap a bridge to log your first one.',
      map: "Map of Ohio's bridges. The list below has the same bridges.",
    },
  },
];`;
const change = (file, from, to) => {
  const text = fs.readFileSync(file, 'utf8');
  if (text.split(from).length !== 2) throw new Error(`expected ${from} once in ${file}`);
  fs.writeFileSync(
    file,
    text.replace(from, () => to),
  );
};
// Answers with its folder, and what throws it away
export function withThirdList() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'third-list-'));
  for (const f of ['app', 'build.mjs', 'package.json'])
    fs.cpSync(path.join(root, f), path.join(dir, f), {recursive: true});
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  const at = f => path.join(dir, 'app', f);
  change(at('places/entries.ts'), '\n];', ENTRY);
  change(at('sw.js'), "  'presidential.json',\n", "  'presidential.json',\n  'bridges.json',\n");
  fs.writeFileSync(at('public/bridges.json'), JSON.stringify(Object.values(BRIDGES)));
  return {dir, drop: () => fs.rmSync(dir, {recursive: true, force: true})};
}
