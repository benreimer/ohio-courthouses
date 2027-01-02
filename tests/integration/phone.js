// Runs the real app at iPhone size in a browser, with a real on-device database and service worker.
// It tests dist/, the files that get published, so run "npm run build" after changing app/.
// "npm test" does that by itself.
// Every test also looks for anything covered, cut off or past the side of the screen. It looks
// after each tap and each text it waits for, and at three sizes at the end. See looks.js.
//   BROWSER=webkit       use Safari's engine instead of Chrome's
//   NODE_LIBS=<folder>   where to find playwright, if it isn't in node_modules
//   SHOTS=<folder>       save a picture of the screen when a test fails
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {look, lookAround} from './looks.js';

const playwright = createRequire(process.env.NODE_LIBS || import.meta.url)('playwright');
export const engine = process.env.BROWSER || 'chromium';
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, '../../dist');
const base = '/ohio-courthouses/';
export const fixture = f => path.join(here, '../fixtures', f);
export const VERSION = fs
  .readFileSync(path.join(dist, 'sw.js'), 'utf8')
  .match(/VERSION = '([^']+)'/)[1];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'courthouses-'));
let made = 0;
export const tempFile = (name, data) => {
  const f = path.join(temp, `${++made}-${name}`); // numbered, so one file never overwrites another
  // Every real backup has the number of its format. In most tests a visit names its courthouse by
  // "fips", as format 3 did
  const said = typeof data === 'object' && !Buffer.isBuffer(data);
  fs.writeFileSync(f, said ? JSON.stringify(data.visits ? {format: 3, ...data} : data) : data);
  return f;
};
export const statehouse = {latitude: 39.9612, longitude: -82.9988, accuracy: 12};
export const pause = ms => new Promise(ok => setTimeout(ok, ms));
const tillMidnight = new Date().setHours(24, 0, 0, 0) - Date.now();
// so today is the same day from the first test in a file to the last
if (tillMidnight < 90_000) await pause(tillMidnight + 1000);
export const day = (() => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map(n => String(n).padStart(2, '0'))
    .join('-');
})();

// the name the app suggests for a file, with the day and the time it was made
export const named = (kind, ending) =>
  new RegExp(`^ohio-courthouse-${kind}-${day}-\\d{4}\\.${ending}$`);

// Reads something again and again until it is what we want, so tests don't
// depend on how fast the computer is.
export async function until(read, want, message, ms = 8000) {
  const end = Date.now() + ms;
  const good = x =>
    want instanceof RegExp
      ? want.test(x)
      : typeof want === 'function'
        ? want(x)
        : isDeepStrictEqual(x, want);
  let got;
  do {
    try {
      got = await read();
      if (good(got)) return got;
    } catch (e) {
      got = e;
    }
    await pause(30);
  } while (Date.now() < end);
  if (got instanceof Error) throw got;
  if (want instanceof RegExp) assert.match(String(got), want, message);
  if (typeof want === 'function')
    assert.fail(`${message || 'not what was wanted'}: ${JSON.stringify(got)}`);
  assert.deepEqual(got, want, message);
}

/* ---------- the website the app comes from ---------- */
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};
// edit(name, bytes): lets a test serve a different release. down: no signal. from: the folder with
// another version, for the phones that are opened while it is set
export const site = {edit: null, down: false, from: null};
const server = http.createServer((q, r) => {
  if (site.down) return q.socket.destroy();
  const u = new URL(q.url, 'http://x').pathname;
  const name = u === base ? 'index.html' : u.replace(base, '');
  const f = path.join(site.from ?? dist, name);
  if (!u.startsWith(base) || !fs.existsSync(f)) {
    r.writeHead(404);
    return r.end();
  }
  const kept = fs.readFileSync(f);
  // without the heading fonts, so nothing comes from the internet
  const b =
    name === 'index.html'
      ? Buffer.from(String(kept).replace(/<link [^>]*fonts\.googleapis[^>]*>/, ''))
      : kept;
  r.writeHead(200, {
    'content-type': TYPES[path.extname(f)] || 'application/octet-stream',
    'cache-control': 'max-age=600',
  });
  r.end(site.edit ? site.edit(name, b) : b);
});
export const loseSignal = () => {
  site.down = true;
  server.closeAllConnections();
};
let browser;
let url;
before(async () => {
  await new Promise(ok => server.listen(0, ok));
  url = `http://localhost:${server.address().port}${base}`;
  browser = await playwright[engine].launch();
});
// a stuck browser must not hang the whole run
const soon = (doing, ms = 10000) => Promise.race([doing.catch(() => {}), pause(ms)]);
after(async () => {
  await soon(browser.close());
  server.close();
  server.closeAllConnections();
  fs.rmSync(temp, {recursive: true, force: true});
});

/* ---------- phones ---------- */
export const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
export const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 10)';
const fromIcon = () => {
  // opened from the home screen, with a share sheet that keeps what it is given
  Object.defineProperty(navigator, 'standalone', {value: true});
  self.shared = [];
  Object.defineProperty(navigator, 'canShare', {value: d => !!d.files, configurable: true});
  Object.defineProperty(navigator, 'share', {
    value: async d => {
      if (self.shareFails) {
        const n = self.shareFails;
        self.shareFails = '';
        throw new DOMException('x', n);
      }
      self.shared.push(d.files[0]);
    },
    configurable: true,
  });
};
class App {
  // the app, open on a phone
  constructor(page, wrong) {
    this.page = page;
    this.old = !!site.from; // another version is no longer ours to put right
    this.wrong = wrong; // what the test will fail for at its end
  }
  $(s) {
    return this.page.locator(s);
  }
  text(s) {
    return this.$(s).innerText();
  }
  async see(s, want, message) {
    const got = await until(() => this.text(s), want, message || s);
    await this.look(`with ${s} “${got.slice(0, 30)}”`);
    return got;
  }
  async look(when) {
    if (this.old) return;
    const {width, height} = this.page.viewportSize();
    for (const p of await look(this.page)) this.wrong.push(`${width} by ${height}, ${when}: ${p}`);
  }
  // the answer on the start screen
  async choose(list = 'courthouse') {
    await this.$(`#go-${list}`).click();
    await until(() => this.$('#count,#tripdone').count(), 1, 'the list is open');
  }
  count(n) {
    return until(async () => parseInt(await this.text('#count')), n, 'courthouses counted');
  }
  async reach(s) {
    // opens the menu for the things that are in it, and closes it for the things that aren't.
    // The trip screens have no menu, so they are closed first
    const inside =
      /^#(plan|shownumbers|zip|csv|old|ismine|istheirs|pal|palname|palok|palno|pallist|app2|offer|offersaid|news|newsoff|check|checked|fresh2|menuoff)\b/.test(
        s,
      );
    const [open, menu] = await this.page.evaluate(() =>
      ['#menubox[open]', '#menuon'].map(s => !!document.querySelector(s)),
    );
    if ((inside || s === '#menuon') && !menu) await this.$('#tripoff').tap();
    if (inside !== open) await this.$(inside ? '#menuon' : '#menuoff').tap();
  }
  async tap(s) {
    await this.reach(s);
    await this.$(s).tap();
    await this.look(`after tapping ${s}`);
  }
  // a moment later, because a second tap in the same moment is not an answer
  async yes() {
    await until(() => this.$('#ask').isVisible(), true, 'asks first');
    await this.look('with the question');
    await pause(450);
    await this.$('#yes').tap();
    await until(() => this.$('#ask').count(), 0, 'the box closes');
  }
  async no() {
    await until(() => this.$('#ask').isVisible(), true, 'asks first');
    await this.look('with the question');
    await this.$('#no').tap();
    await until(() => this.$('#ask').count(), 0, 'the box closes');
  }
  county(f) {
    return this.tap(`#rows button[data-f="${f}"]`);
  }
  line(f) {
    return this.text(`#rows button[data-f="${f}"]`);
  }
  color(f) {
    return this.$(`path[data-f="${f}"]`).getAttribute('class');
  }
  async drawn(clip) {
    // what is really on the screen there, as rows of [red, green, blue]
    const picture = await this.page.screenshot({clip});
    const blank = await this.page.context().newPage();
    const rows = await blank.evaluate(async base64 => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const {width, height} = image;
      const pen = Object.assign(document.createElement('canvas'), {width, height}).getContext('2d');
      pen.drawImage(image, 0, 0);
      const {data} = pen.getImageData(0, 0, width, height);
      return Array.from({length: height}, (_, y) =>
        Array.from({length: width}, (_, x) => [
          ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3),
        ]),
      );
    }, picture.toString('base64'));
    await blank.close();
    return rows;
  }
  stops() {
    return this.page.evaluate(() =>
      [...document.querySelectorAll('#rows li')].map(
        l => l.querySelector('.stop').textContent + ' ' + l.querySelector('b').textContent,
      ),
    );
  }
  async trip(name) {
    await this.tap('#plan');
    await this.$('#trips button').filter({hasText: name}).tap();
    await this.see('#trip h2', name);
  }
  rows() {
    return this.page.evaluate(() =>
      [...document.querySelectorAll('#rows li:not([hidden])')].map(l =>
        (l.querySelector('b').textContent + ' ' + l.querySelector('em').textContent).trim(),
      ),
    );
  }
  async give(s, files) {
    await this.reach(s);
    return this.$(s).setInputFiles(files);
  }
  async mark(f, note) {
    await this.county(f);
    await this.tap('#mark');
    await this.see('#say', 'Saved.');
    if (note) {
      await this.$('#notes').fill(note);
      await this.$('#notes').blur();
    }
    await this.tap('#x');
    await until(
      () => this.visit(f),
      v => v && v.notes === (note || ''),
      'visit saved',
    );
  }
  stored(store) {
    // what is really in the phone's database
    return this.page.evaluate(
      store =>
        new Promise((ok, no) => {
          const r = indexedDB.open('courthouses');
          r.onerror = () => no(r.error);
          r.onsuccess = () => {
            if (!r.result.objectStoreNames.contains(store)) {
              r.result.close();
              return no(new Error('the database has no ' + store));
            }
            const q = r.result.transaction(store).objectStore(store).getAll();
            q.onsuccess = () => {
              r.result.close();
              ok(
                q.result.map(x => {
                  if (!x.data) return x;
                  const b = new Uint8Array(x.data);
                  return {
                    ...x,
                    data: undefined,
                    size: b.length,
                    start: [b[0], b[1]],
                    exif: new TextDecoder('latin1').decode(b.slice(0, 4000)).includes('Exif'),
                  };
                }),
              );
            };
          };
        }),
      store,
    );
  }
  async visit(id) {
    return (await this.stored('visits')).find(v => v.id === id);
  }
  pictures(s) {
    return this.page.evaluate(
      s => [...document.querySelectorAll(s + ' img')].filter(i => i.naturalWidth > 0).length,
      s,
    );
  }
  async addPhotos(...names) {
    const n = (await this.stored('photos')).length;
    await this.give('#file', names.map(fixture));
    await until(
      async () => (await this.stored('photos')).length,
      n + names.filter(x => !x.startsWith('not')).length,
      'photos saved',
    );
  }
  async shared(i = -1) {
    return Buffer.from(
      await this.page.evaluate(
        async i => [...new Uint8Array(await self.shared.at(i).arrayBuffer())],
        i,
      ),
    );
  }
  async backup(name = 'backup.zip') {
    const n = await this.page.evaluate(() => self.shared.length);
    await this.tap('#zip');
    await until(() => this.page.evaluate(() => self.shared.length), n + 1, 'backup shared');
    await this.see('#told', /^(Backup made\.|Made )/); // up to 1.3.10 it said “Made”
    return tempFile(name, await this.shared());
  }
  async merge(file, name) {
    await this.give('#pal', file);
    if (name) {
      await this.$('#palname').fill(name);
      await this.tap('#palok');
    }
    await this.see('#met', /^Merged /);
    assert.equal(await this.$('#palform').count(), 0, 'there is nothing left to ask');
    return this.text('#met');
  }
  close() {
    return this.page.close();
  }
}
// it('does something', async ({phone, t}) => { const p = await phone();
// const app = await p.open(); ... })
export function it(name, options, fn = options) {
  test(name, {timeout: 60000, ...(typeof options === 'object' ? options : {})}, async t => {
    const phones = [];
    const errors = [];
    const failed = [];
    const wrong = [];
    site.edit = null;
    site.down = false;
    site.from = null;
    const phone = async (o = {}, init = fromIcon) => {
      const c = await browser.newContext({
        viewport: {width: 390, height: 760},
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: IPHONE,
        ...o,
      });
      phones.push(c);
      // this also turns off the browser's own cache, so a page that was
      // just changed is never an old one
      await c.route(/fonts\.g/, r => r.abort());
      if (init) await c.addInitScript(init);
      c.setDefaultTimeout(15000);
      // list: the one that is chosen if the app asks, or null to leave it at the question
      c.open = async (ready = true, list = 'courthouse') => {
        const page = await c.newPage();
        page.on('pageerror', e =>
          errors.push(`${e.message} ${String(e.stack ?? '').split('\n')[0]}`.trim()),
        );
        page.on('requestfailed', r =>
          failed.push(`${new URL(r.url()).pathname} ${r.failure()?.errorText}`),
        );
        await page.goto(url);
        const a = new App(page, wrong);
        if (ready) {
          // the count, or how far the trip has got if it opens on one
          const count = () =>
            page.evaluate(
              () => document.querySelector('#start strong,#count,#tripdone')?.innerText,
            );
          await until(count, /^\d/, 'visits loaded');
          await a.look('once it has opened');
          if (list && (await a.$('#start').count())) await a.choose(list);
        }
        return a;
      };
      return c;
    };
    try {
      await Promise.race([
        fn({phone, t, url}),
        pause(50000).then(() => {
          throw new Error('stuck for 50 seconds');
        }),
      ]);
      if (errors.length)
        throw new Error(
          `script errors: ${errors.join(' | ')}. Didn't load, newest last: ${failed.slice(-6).join(', ') || 'nothing'}`.replace(
            /\s+/g,
            ' ',
          ),
        );
      for (const page of phones.flatMap(c => c.pages()))
        wrong.push(...(await lookAround(page, engine === 'chromium')).map(p => `at the end, ${p}`));
      if (wrong.length)
        throw new Error(
          `the screen doesn't look right:\n${[...new Set(wrong)].slice(0, 12).join('\n')}`,
        );
    } catch (e) {
      if (process.env.SHOTS)
        for (const [i, p] of phones.flatMap(c => c.pages()).entries())
          await p
            .screenshot({
              path: path.join(process.env.SHOTS, `${name.replace(/\W+/g, '-')}-${i}.png`),
            })
            .catch(() => {});
      throw e;
    } finally {
      site.edit = null;
      site.down = false;
      site.from = null;
      for (const c of phones) await soon(c.close());
    }
  });
}
