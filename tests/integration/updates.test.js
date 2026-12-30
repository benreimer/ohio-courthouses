// No signal, new releases, and data saved by earlier releases.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixture, it, loseSignal, pause, site, tempFile, until, VERSION} from './phone.js';
const release = (v, page = b => b) => (name, b) => name === 'sw.js' ? String(b).replace(`'${VERSION}'`, `'${v}'`) : name === 'index.html' ? page(String(b).replace(`content="${VERSION}"`, `content="${v}"`)) : b;
const kept = (app, v) => until(() => app.page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return {copies: await caches.keys(), inUse: r?.active?.state === 'activated' && !r.installing && !r.waiting}; }), k => k.copies.includes(v) && k.inUse, 'copy kept on the phone, and in use');   // the copy is named before it is filled, so its name alone is not enough

it('these tests load nothing from the internet', async ({phone, url}) => {   // a font still on its way when a new release takes over fails a test for nothing
  const app = await (await phone()).open(), {origin} = new URL(url); await kept(app, VERSION); assert.deepEqual(await app.page.evaluate(origin => [...document.querySelectorAll('[src], link[href]')].map(e => e.src || e.href).concat(performance.getEntriesByType('resource').map(r => r.name)).filter(u => /^http/.test(u) && !u.startsWith(origin)), origin), []);
});
it('opens and saves with no signal', async ({phone, url}) => {
  const p = await phone(); let app = await p.open(); await kept(app, VERSION); await app.close(); loseSignal(); await assert.rejects(fetch(url), 'the website really is out of reach');
  app = await p.open(); assert.equal((await app.rows()).length, 88); assert.equal(await app.$('.co').count(), 88); await app.mark('39053', 'No bars here'); await app.close(); app = await p.open(); await app.count(1); await app.tap('#nearon'); await app.$('#town').fill('lima'); await app.tap('#hits li >> nth=0'); await app.see('#found', /of Lima/);
});
for (let round = 1; round <= 10; round++) it(`a new release is offered ${round}`, async ({phone}) => {
  const p = await phone(); let app = await p.open(); await kept(app, VERSION); await app.mark('39001', 'Before'); await app.close();
  site.edit = release('app-next', t => t.replace('<title>Ohio courthouses', '<title>Newer app')); app = await p.open(); await app.see('#note', /^A new version is ready\./); assert.equal(await app.page.title(), 'Ohio courthouses'); await app.county('39001'); await app.$('#notes').fill('Typed just before'); await app.$('#x').tap();
  await app.tap('#fresh'); await until(() => app.page.title(), 'Newer app'); await app.count(1); assert.equal((await app.visit('39001')).notes, 'Typed just before'); assert.equal((await app.page.evaluate(() => caches.keys())).includes(VERSION), false, 'the old copy is cleared');
});
it('a note still being typed is saved before the new release opens', async ({phone}) => {
  const p = await phone(); let app = await p.open(); await kept(app, VERSION); await app.mark('39001', 'Before'); await app.close(); site.edit = release('app-next', t => t.replace('<title>Ohio courthouses', '<title>Newer app')); app = await p.open(); await app.see('#note', /^A new version is ready\./);
  await app.county('39001'); await app.$('#notes').fill('Not finished'); await app.page.evaluate(() => document.querySelector('#fresh').click()); await until(() => app.page.title(), 'Newer app'); await app.count(1); assert.equal((await app.visit('39001')).notes, 'Not finished');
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
it('everything saved by app-6 opens in this version', async ({phone, url}) => {   // written the way app-6 writes it, so don't change this data to suit new code
  const at = '2026-11-05T15:00:00.000Z', pic = [...fs.readFileSync(fixture('pic1.jpg'))];
  const old = {visits: [{id: '39049', visitedOn: '2026-11-02', notes: 'Domed', photoIds: ['p-abc123'], updatedAt: at}, {id: '39097', visitedOn: '2026-11-03', notes: '', photoIds: [], updatedAt: at}, {id: '39041-2', visitedOn: '2026-11-04', notes: '', photoIds: [], updatedAt: at}],
    photos: [{id: 'p-abc123', type: 'image/jpeg', data: pic}, {id: 'f-0a1b2c3d-p-def456', type: 'image/jpeg', data: pic}],
    friends: [{id: 'f-0a1b2c3d', name: 'Sam', owner: 'u-0123456789abcdef', mergedAt: at, visits: {39097: {visitedOn: '2026-10-01', notes: 'Sam was here', photoIds: ['f-0a1b2c3d-p-def456']}, 39007: {visitedOn: '2026-10-02', notes: '', photoIds: []}}}],
    settings: [{id: 'me', value: 'u-fedcba9876543210'}, {id: 'goal', value: 'all'}, {id: 'mapsApp', value: 'waze'}, {id: 'lastBackup', value: at}, {id: 'near', value: {on: true, miles: 40, lat: 39.9612, lng: -82.9988, label: 'Columbus', gps: false, setAt: ''}}]};
  const p = await phone(), before = await p.newPage(); await before.route(url, r => r.fulfill({contentType: 'text/html', body: '<p>x'})); await before.goto(url);
  await before.evaluate(old => new Promise((ok, no) => { const r = indexedDB.open('courthouses', 2); r.onupgradeneeded = () => { for (const n in old) r.result.createObjectStore(n, {keyPath: 'id'}); }; r.onsuccess = () => { const t = r.result.transaction(Object.keys(old), 'readwrite'); for (const n in old) for (const x of old[n]) t.objectStore(n).put(x.data ? {...x, data: new Uint8Array(x.data).buffer} : x); t.oncomplete = () => { r.result.close(); ok(); }; t.onabort = no; }; }), old); await before.close();
  const app = await p.open(); await app.count(3); await app.see('#g-mine', '2 yours'); await app.see('#found', /within 40 miles of Columbus/); await app.see('#kept', /^Last backup .+ Nothing has changed since\.$/); await app.see('#pallist', /Sam/); assert.equal(await app.$('#app2').inputValue(), 'waze');
  await app.tap('#nearoff'); await app.county('39049'); assert.equal(await app.$('#notes').inputValue(), 'Domed'); await until(() => app.pictures('#pics'), 1); assert.match(await app.$('#go').getAttribute('href'), /waze/); await app.tap('#x'); await app.county('39097'); await app.see('#pals', /Sam was here/); await until(() => app.pictures('#pals'), 1); await app.tap('#x'); await app.county('39041'); await app.see('#seen', 'Seen Nov 4, 2026');
  assert.deepEqual((await app.stored('visits')).map(v => [v.id, v.updatedAt]), [['39041-2', at], ['39049', at], ['39097', at]], 'nothing was rewritten'); assert.equal((await app.stored('settings')).find(s => s.id === 'me').value, 'u-fedcba9876543210');
});
