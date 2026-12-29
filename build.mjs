// Turns app/ into dist/, the files phones load. The script goes inside the page, so the two can never be from different releases.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const {build} = createRequire(import.meta.url)('esbuild');
const root = path.dirname(fileURLToPath(import.meta.url)), app = path.join(root, 'app');
const COPIED = /\.(json|png|webmanifest)$|^sw\.js$/, TAG = '<script type="module" src="main.js"></script>';

export async function make(out = path.join(root, 'dist')) {
  const {outputFiles: [js]} = await build({entryPoints: [path.join(app, 'main.js')], bundle: true, minify: true, format: 'esm', target: 'es2022', jsx: 'automatic', charset: 'utf8', write: false, define: {'process.env.NODE_ENV': '"production"'}, logLevel: 'warning'});
  const page = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  if (page.split(TAG).length !== 2 || /<\/script/i.test(js.text)) throw new Error("the script can't be put into the page");
  fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out, {recursive: true});
  for (const f of fs.readdirSync(app).filter(f => COPIED.test(f))) fs.copyFileSync(path.join(app, f), path.join(out, f));
  fs.writeFileSync(path.join(out, 'index.html'), page.replace(TAG, () => `<script type="module">\n${js.text}</script>`));
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('built', path.relative(root, await make()));
