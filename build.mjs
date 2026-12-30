// Turns app/ into dist/, the files phones load. The script is named after what is in it, so a page
// can only ever load the script it was built with.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {CHANGES, SHOWN} from './app/changes.ts';
const {build} = createRequire(import.meta.url)('esbuild');
const root = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(root, 'app');
const COPIED = /\.(json|png|webmanifest)$/;
// Phones get only the notes they show, so the download doesn't grow with every release
const latestChanges = {
  name: 'latest-changes',
  setup(b) {
    b.onLoad({filter: /[\\/]app[\\/]changes\.ts$/}, () => ({
      contents: `export const CHANGES = ${JSON.stringify(CHANGES.slice(0, SHOWN))};`,
    }));
  },
};
const swap = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`expected ${from} once`);
  return text.replace(from, () => to);
};

export async function make(out = path.join(root, 'dist')) {
  const {
    outputFiles: [js],
  } = await build({
    entryPoints: [path.join(app, 'main.js')],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    jsx: 'automatic',
    charset: 'utf8',
    write: false,
    define: {'process.env.NODE_ENV': '"production"'},
    logLevel: 'warning',
    plugins: [latestChanges],
  });
  const name = `main-${createHash('sha256').update(js.contents).digest('hex').slice(0, 10)}.js`;
  const read = f => fs.readFileSync(path.join(app, f), 'utf8');
  fs.rmSync(out, {recursive: true, force: true});
  fs.mkdirSync(out, {recursive: true});
  for (const f of fs.readdirSync(app).filter(f => COPIED.test(f)))
    fs.copyFileSync(path.join(app, f), path.join(out, f));
  fs.writeFileSync(path.join(out, name), js.contents);
  fs.writeFileSync(
    path.join(out, 'index.html'),
    swap(read('index.html'), 'src="main.js"', `src="${name}"`),
  );
  fs.writeFileSync(path.join(out, 'sw.js'), swap(read('sw.js'), "'main.js'", `'${name}'`));
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log('built', path.relative(root, await make()));
