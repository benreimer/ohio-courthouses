// No signal, new releases, and data saved by earlier releases.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {it, until, site, VERSION, fixture, tempFile, loseSignal, pause} from './phone.js';
const release = (v, page = b => b) => (name, b) => name === 'sw.js' ? String(b).replace(`'${VERSION}'`, `'${v}'`) : name === 'index.html' ? page(String(b).replace(`content="${VERSION}"`, `content="${v}"`)) : b;
const kept = (app, v) => until(() => app.page.evaluate(() => caches.keys()), k => k.includes(v), 'copy kept on the phone');

it('opens and saves with no signal', async ({phone, url}) => {
  const p = await phone(); let app = await p.open(); await kept(app, VERSION); await app.close(); loseSignal(); await assert.rejects(fetch(url), 'the website really is out of reach');
  app = await p.open(); assert.equal((await app.rows()).length, 88); assert.equal(await app.$('.co').count(), 88); await app.mark('39053', 'No bars here'); await app.close(); app = await p.open(); await app.count(1); await app.tap('#nearon'); await app.$('#town').fill('lima'); await app.tap('#hits li >> nth=0'); await app.see('#found', /of Lima/);
});
it('a new release is offered, and visits and friends stay', async ({phone}) => {
  const p = await phone(); let app = await p.open(); await kept(app, VERSION); await app.mark('39001', 'Before'); await app.close();
  site.edit = release('app-next', t => t.replace('Ohio courthouses</h1>', 'Newer app</h1>')); app = await p.open(); await app.see('#note', /^A new version is ready\./); await app.see('h1', 'Ohio courthouses'); await app.county('39001'); await app.$('#notes').fill('Typed just before'); await app.$('#x').tap();
  await app.tap('#fresh'); await app.see('h1', 'Newer app'); await app.count(1); assert.equal((await app.visit('39001')).notes, 'Typed just before'); assert.equal((await app.page.evaluate(() => caches.keys())).includes(VERSION), false, 'the old copy is cleared');
});
it('a half-finished release is ignored', async ({phone}) => {
  const p = await phone(); let app = await p.open(); await kept(app, VERSION); await app.close(); let asked = 0;
  site.edit = (name, b) => { if (name === 'sw.js') asked++; return name === 'sw.js' ? release('app-half')(name, b) : b; }; app = await p.open(); await until(() => asked, n => n > 0); await pause(1000);
  assert.doesNotMatch(await app.text('#note'), /new version/); assert.ok((await app.page.evaluate(() => caches.keys())).includes(VERSION));
});
it('visits saved by the first release are kept, and friends work there', async ({phone, url}) => {
  const p = await phone(), old = await p.newPage(); await old.route(url, r => r.fulfill({contentType: 'text/html', body: '<p>x'})); await old.goto(url);
  await old.evaluate(() => new Promise(ok => { const r = indexedDB.open('courthouses', 1); r.onupgradeneeded = () => { for (const n of ['visits', 'photos', 'settings']) r.result.createObjectStore(n, {keyPath: 'id'}); }; r.onsuccess = () => { const t = r.result.transaction('visits', 'readwrite'); t.objectStore('visits').put({id: '39001', visitedOn: '2026-01-02', notes: 'kept', photoIds: [], updatedAt: '2026-01-02T10:00:00.000Z'}); t.oncomplete = () => { r.result.close(); ok(); }; }; })); await old.close();
  const app = await p.open(); await app.count(1); assert.equal((await app.visit('39001')).notes, 'kept'); await app.merge(tempFile('sam.json', {visits: [{fips: '39007', visitedOn: '2026-01-05'}]}), 'Sam'); await app.see('#g-all', '2 together');
});
it('a phone that still has the first test page gets the app', async ({phone}) => {
  const p = await phone(), first = {'index.html': fs.readFileSync(fixture('phone-check.html')), 'sw.js': fs.readFileSync(fixture('phone-check-sw.js'))}; site.edit = (n, b) => first[n] || b; let app = await p.open(false); await app.see('h1', 'Phone check'); await pause(800); await app.close();
  site.edit = null; app = await p.open(false); await kept(app, VERSION); await app.close(); app = await p.open(); await app.see('h1', 'Ohio courthouses'); await app.count(0);
});
