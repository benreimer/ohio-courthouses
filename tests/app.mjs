// Runs the app at iPhone size in Chromium, with a real on-device database and service worker.
// NODE_LIBS=<folder with playwright> node tests/app.mjs     SHOTS=<folder for screenshots>
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(process.env.NODE_LIBS || import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.join(here, '../docs'), shots = process.env.SHOTS || '/tmp', base = '/ohio-courthouses/', url = 'http://localhost:8130' + base;
const { makeZip, readZip } = await import(path.join(site, 'zip.js'));
const fix = f => path.join(here, 'fixtures', f);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const VERSION = fs.readFileSync(path.join(site, 'sw.js'), 'utf8').match(/VERSION = '([^']+)'/)[1], other = v => (n, b) => n === 'sw.js' ? String(b).replace(`'${VERSION}'`, `'${v}'`) : b;
let edit = null;   // lets a test serve a different release
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x').pathname, name = u === base ? 'index.html' : u.replace(base, ''), f = path.join(site, name);
  if (!u.startsWith(base) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (edit) b = edit(name, b);
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); r.end(b);
}).listen(8130);
const res = [], ok = (n, v, x = '') => { res.push(!!v); console.log(v ? 'pass' : 'FAIL', n, v ? '' : x); };
const br = await chromium.launch(), IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const icon = () => { Object.defineProperty(navigator, 'standalone', { value: true }); self.shared = []; navigator.canShare = d => !!d.files; navigator.share = async d => { if (self.shareFails) { const n = self.shareFails; self.shareFails = ''; throw new DOMException('x', n); } self.shared.push(d.files[0]); }; };
const phone = async (o = {}, init = icon) => { const c = await br.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IPHONE, ...o }); await c.route(/fonts\.g/, r => r.abort()); if (init) await c.addInitScript(init); return c; };
const errs = [];
const open = async (c, wait = 500) => { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); await p.waitForTimeout(wait); return p; };
const txt = (p, s) => p.locator(s).innerText();
const all = (p, store) => p.evaluate(store => new Promise((ok, no) => { const r = indexedDB.open('courthouses'); r.onsuccess = () => { const q = r.result.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.map(x => x.data ? { ...x, data: undefined, size: x.data.byteLength, head: [...new Uint8Array(x.data).slice(0, 2)], exif: new TextDecoder('latin1').decode(new Uint8Array(x.data).slice(0, 4000)).includes('Exif') } : x)); }; }; }), store);
const visit = async (p, id) => (await all(p, 'visits')).find(v => v.id === id);
const rows = p => p.evaluate(() => [...document.querySelectorAll('#rows li:not([hidden])')].map(l => l.querySelector('b').textContent + ' ' + l.querySelector('em').textContent));
const tapRow = (p, f) => p.locator(`#rows button[data-f="${f}"]`).tap();
const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
let zipFile, zipBytes;

{ // opened in Safari instead of from the icon
  const c = await phone({}, null), p = await open(c); ok('Safari is told to use the icon', await p.locator('#install').isVisible()); await p.screenshot({ path: shots + '/p0.png' }); await c.close();
  const d = await phone({ userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 10)' }, null), q = await open(d); ok('Android is not', await q.locator('#install').isHidden()); await d.close();
}
{ // marking, dates, notes, photos, and all of it still there after closing
  const c = await phone(); let p = await open(c);
  ok('no Safari message from the icon', await p.locator('#install').isHidden());
  ok('starts at 0 of 88', (await txt(p, '#count')).startsWith('0') && (await rows(p)).length === 88, await txt(p, '#count')); ok('nothing to back up yet', await p.locator('#zip').isDisabled() && await p.locator('#old').isEnabled());
  await p.screenshot({ path: shots + '/p1.png' });
  const [x, y] = await p.evaluate(() => { const b = document.querySelector('path[data-f="39049"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  await p.touchscreen.tap(x, y); await p.waitForTimeout(400); ok('map tap opens Franklin', (await txt(p, '#who')) === 'Franklin County Courthouse');
  await p.locator('#mark').tap(); await p.waitForTimeout(150); ok('marked and counted', (await txt(p, '#count')).startsWith('1') && (await visit(p, '39049')).visitedOn === day);
  await p.locator('#drop').tap(); await p.waitForTimeout(100); ok('removed', !(await visit(p, '39049'))); await p.locator('#back').tap(); await p.waitForTimeout(100); ok('undo', !!(await visit(p, '39049')));
  await p.locator('#date').fill('2024-05-11'); await p.locator('#date').blur(); await p.waitForTimeout(100); ok('date change', (await visit(p, '39049')).visitedOn === '2024-05-11');
  await p.locator('#date').fill('2199-01-01'); await p.locator('#date').blur(); await p.waitForTimeout(100); ok('future date refused', (await visit(p, '39049')).visitedOn === '2024-05-11' && (await txt(p, '#say')).includes('future'));
  await p.locator('#x').tap(); await tapRow(p, '39097'); await p.locator('#mark').tap(); await p.waitForTimeout(100);
  await p.locator('#notes').fill('Clock tower, "Lady Justice"\n=great'); await p.locator('#x').tap(); await p.waitForTimeout(150); ok('closing the card saves the note', (await visit(p, '39097')).notes.startsWith('Clock'));
  await tapRow(p, '39097'); await p.locator('#file').setInputFiles([fix('pic1.jpg'), fix('pic2.jpg'), fix('not-a-picture.jpg')]); await p.waitForTimeout(1800);
  const v = await visit(p, '39097'), pics = await all(p, 'photos');
  ok('two photos saved with the note', v.photoIds.length === 2 && v.notes.startsWith('Clock') && pics.length === 2, JSON.stringify(v)); ok('photos are JPEGs without location data', pics.every(q => q.head.join() === '255,216' && !q.exif)); ok('unreadable file explained', (await txt(p, '#oops')).includes("couldn't be read"));
  ok('photos show', await p.evaluate(() => [...document.querySelectorAll('#pics img')].filter(i => i.naturalWidth > 0).length === 2)); await p.locator('#card').evaluate(e => e.scrollTop = 9999); await p.screenshot({ path: shots + '/p2.png' });
  await p.locator('#x').tap(); await tapRow(p, '39041'); await p.locator('#seen').tap(); await p.waitForTimeout(100); ok('second building saved but not counted', !!(await visit(p, '39041-2')) && (await txt(p, '#count')).startsWith('2'));
  await p.locator('#app').selectOption('waze'); await p.waitForTimeout(100); await p.close(); p = await open(c);
  ok('everything is there after closing', (await txt(p, '#count')).startsWith('2') && (await txt(p, '#rows button[data-f="39097"] i')) === 'London · notes · 2 photos', await txt(p, '#rows button[data-f="39097"] i'));
  await tapRow(p, '39041'); ok('maps app remembered', (await p.locator('#go').getAttribute('href')).startsWith('https://waze.com')); await p.locator('#app').selectOption('apple'); ok('Apple Maps link', (await p.locator('#go').getAttribute('href')) === 'https://maps.apple.com/?daddr=91%20N%20Sandusky%20St%2C%20Delaware%2C%20OH%2043015'); await p.locator('#x').tap();
  // photo viewer
  await tapRow(p, '39097'); await p.waitForTimeout(200); await p.locator('#pics button').first().tap(); await p.waitForTimeout(150); ok('photo opens large', await p.evaluate(() => document.getElementById('bigimg').naturalWidth > 1000)); await p.locator('#shut').tap(); await p.locator('#x').tap();
  // search, filters, zoom
  await p.locator('#q').fill('columbus'); ok('search', (await rows(p)).length === 1); await p.locator('#q').fill(''); await p.locator('#t-done').tap(); ok('visited filter', (await rows(p)).length === 2); await p.locator('#t-all').tap();
  const cdp = await c.newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); await p.evaluate(() => scrollTo(0, 0));
  await T('touchStart', [[180, 330]]); await T('touchStart', [[180, 330], [210, 330]]); for (let i = 1; i <= 8; i++) await T('touchMove', [[180 - i * 8, 330], [210 + i * 8, 330]]); await T('touchEnd', []); await p.waitForTimeout(100);
  ok('pinch zooms', +(await p.evaluate(() => document.querySelector('#map > g').getAttribute('transform').match(/scale\(([\d.]+)/)[1])) > 3); await p.locator('#zout').tap(); await p.locator('#zout').tap(); await p.locator('#zout').tap();
  // backup
  await p.locator('#zip').scrollIntoViewIfNeeded(); ok('says there is no backup', (await txt(p, '#kept')) === 'No backup yet.'); await p.screenshot({ path: shots + '/p3.png' });
  await p.evaluate(() => { self.shareFails = 'AbortError'; }); await p.locator('#zip').tap(); await p.waitForTimeout(300); ok('closed share sheet is not a backup', (await txt(p, '#told')) === 'Nothing was saved.' && (await txt(p, '#kept')) === 'No backup yet.');
  await p.evaluate(() => { self.shareFails = 'NotAllowedError'; }); await p.locator('#zip').tap(); await p.waitForTimeout(300); ok('asks for a fresh tap when needed', (await txt(p, '#zip')) === 'Save backup file'); await p.locator('#zip').tap(); await p.waitForTimeout(300);
  ok('backup made', (await txt(p, '#told')).startsWith('Made ohio-courthouse-backup-' + day + '.zip') && (await txt(p, '#zip')) === 'Back up' && /^Last backup today at .+ Nothing has changed since\.$/.test(await txt(p, '#kept')), await txt(p, '#kept'));
  zipBytes = Buffer.from(await p.evaluate(async () => [...new Uint8Array(await self.shared[0].arrayBuffer())])); zipFile = shots + '/backup.zip'; fs.writeFileSync(zipFile, zipBytes);
  const z = readZip(new Uint8Array(zipBytes).buffer), j = JSON.parse(new TextDecoder().decode(z.get('visits.json'))); ok('backup holds visits, second building and photos', j.visits.length === 3 && z.size === 3 && j.visits.find(v => v.fips === '39041').secondBuilding.seenOn === day && j.visits.find(v => v.fips === '39097').photos.every(q => z.get(q.file).length > 1000), JSON.stringify(j).slice(0, 300)); ok('backup leaves location out', !/lat|lng|near/.test(JSON.stringify(j)));
  await p.locator('#csv').tap(); await p.waitForTimeout(150); const csv = await p.evaluate(() => self.shared[1].text()); ok('spreadsheet', csv.includes('"Clock tower, ""Lady Justice""\n=great"') && csv.includes('Franklin'), csv);
  // deleting photos and visits
  await tapRow(p, '39097'); await p.waitForTimeout(150); await p.locator('#pics button').first().tap(); await p.locator('#bin').tap(); ok('delete photo asks first', (await all(p, 'photos')).length === 2); await p.locator('#bin').tap(); await p.waitForTimeout(150); ok('photo deleted', (await all(p, 'photos')).length === 1 && (await visit(p, '39097')).photoIds.length === 1);
  await p.locator('#drop').tap(); ok('removing a visit with photos asks', (await txt(p, '#say')).includes('delete its photo')); await p.locator('#yes').tap(); await p.waitForTimeout(150); ok('visit and photo gone', (await all(p, 'photos')).length === 0 && !(await visit(p, '39097'))); await p.locator('#x').tap();
  // restore over what is here
  await p.locator('#old').setInputFiles(zipFile); await p.waitForTimeout(400); ok('restore brings back only what is missing', (await txt(p, '#told')) === '1 visit added, 1 visit already here.' && (await all(p, 'photos')).length === 2, await txt(p, '#told'));
  await p.locator('#old').setInputFiles(zipFile); await p.waitForTimeout(400); ok('restoring twice changes nothing', (await txt(p, '#told')) === '2 visits already here.', await txt(p, '#told'));
  await p.locator('#old').setInputFiles(fix('pic2.jpg')); await p.waitForTimeout(300); ok('wrong file refused', (await txt(p, '#told')).includes("isn't a backup") && (await txt(p, '#count')).startsWith('2'));
  await c.close();
}
{ // a new phone: restore a backup, then the file from the Claude version
  const c = await phone(), p = await open(c); await p.locator('#old').setInputFiles(zipFile); await p.waitForTimeout(300); ok('asks whose backup it is', (await txt(p, '#told')).startsWith('That backup was made on another phone.') && (await txt(p, '#count')).startsWith('0')); await p.locator('#ismine').tap(); await p.waitForTimeout(500);
  ok('new phone gets everything', (await txt(p, '#count')).startsWith('2') && (await all(p, 'photos')).length === 2 && !!(await visit(p, '39041-2')), await txt(p, '#told')); await tapRow(p, '39097'); await p.waitForTimeout(250); ok('restored photos show', await p.evaluate(() => [...document.querySelectorAll('#pics img')].filter(i => i.naturalWidth > 0).length === 2)); await p.locator('#x').tap();
  const old = { from: 'Ohio courthouse tracker', format: 1, visits: [{ fips: '39097', visitedOn: '2020-01-01', notes: 'older', photoIds: [] }, { fips: '39011', visitedOn: '2026-02-14', notes: '', photoIds: ['photo-0001'] }, { fips: '39053', visitedOn: '2026-02-14', notes: 'Brown stone', photoIds: [] }, { fips: '99999', visitedOn: '2026-01-01' }, { fips: '39001', visitedOn: '2199-01-01' }, { fips: '39035', visitedOn: null, secondBuilding: { seenOn: '2025-06-01' } }] };
  fs.writeFileSync(shots + '/claude.json', JSON.stringify(old)); await p.locator('#old').setInputFiles(shots + '/claude.json'); await p.waitForTimeout(400);
  ok('Claude version file: adds, keeps what is newer, skips nonsense', (await txt(p, '#told')) === '2 visits added, 1 visit already here. 1 photo wasn’t in the file, so add it again.' && (await visit(p, '39097')).notes.startsWith('Clock') && !!(await visit(p, '39035-2')) && !(await visit(p, '39001')), await txt(p, '#told'));
  const newer = { visits: [{ fips: '39097', visitedOn: '2026-01-05', notes: 'newer', updatedAt: '2199-01-01T00:00:00.000Z', photos: [] }] }; fs.writeFileSync(shots + '/newer.json', JSON.stringify(newer)); await p.locator('#old').setInputFiles(shots + '/newer.json'); await p.waitForTimeout(300); ok('a newer copy wins', (await visit(p, '39097')).notes === 'newer' && (await all(p, 'photos')).length === 0, await txt(p, '#told'));
  await c.close();
}
{ // backup reminder, and saves that fail
  const c = await phone(); const p = await open(c); for (const f of ['39001', '39003', '39005', '39007', '39009']) { await tapRow(p, f); await p.locator('#mark').tap(); await p.locator('#x').tap(); } await p.waitForTimeout(150);
  ok('reminds after five visits', (await txt(p, '#note')).startsWith("5 visits aren't backed up.")); await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: shots + '/p4.png' }); await p.locator('#backup').tap(); await p.waitForTimeout(1800); ok('reminder leads to the backup', await p.locator('#zip').evaluate(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }));
  await p.evaluate(() => { self.realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
  await tapRow(p, '39013'); await p.locator('#mark').tap(); await p.waitForTimeout(150); ok('full phone: visit not counted, and says so', (await txt(p, '#count')).startsWith('5') && (await txt(p, '#say')).includes('out of storage'), await txt(p, '#say'));
  await p.locator('#x').tap(); await tapRow(p, '39001'); await p.locator('#notes').fill('Do not lose me'); await p.locator('#notes').blur(); await p.waitForTimeout(150); ok('full phone: typed note stays on screen', (await p.locator('#notes').inputValue()) === 'Do not lose me');
  await p.evaluate(() => { IDBObjectStore.prototype.put = self.realPut; const real = IDBDatabase.prototype.transaction; let n = 0; IDBDatabase.prototype.transaction = function (...a) { if (!n++) throw new DOMException('gone', 'InvalidStateError'); return real.apply(this, a); }; });
  await p.locator('#notes').fill('Do not lose me!'); await p.locator('#notes').blur(); await p.waitForTimeout(200); ok('dropped database is opened again', (await visit(p, '39001')).notes === 'Do not lose me!' && (await txt(p, '#say')) === 'Saved.', await txt(p, '#say'));
  await c.close();
}
{ // near me with the phone's location
  const c = await phone({ permissions: ['geolocation'], geolocation: { latitude: 39.9612, longitude: -82.9988, accuracy: 12 } }); let p = await open(c);
  await p.locator('#nearon').tap(); await p.waitForTimeout(400); let r = await rows(p); ok('one tap finds what is near', r[0] === 'Franklin Under 1 mi' && r[1] === 'Delaware 24 mi' && r.length === 17, r.join());
  ok('says where and when', (await txt(p, '#found')) === '17 courthouses within 50 miles of where you are, none visited yet.' && /^Near Columbus, found today at /.test(await txt(p, '#hint')), await txt(p, '#found') + await txt(p, '#hint')); await p.screenshot({ path: shots + '/p5.png' }); await p.locator('#nearin').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 260)); await p.screenshot({ path: shots + '/p6.png' });
  await p.locator('#miles').fill('30'); await p.locator('#miles').blur(); ok('miles', (await rows(p)).length === 6, (await rows(p)).join()); await p.locator('#slide').evaluate(e => { e.value = 100; e.dispatchEvent(new Event('input')); }); ok('slider', (await p.locator('#miles').inputValue()) === '100');
  await p.waitForTimeout(600); await p.close(); p = await open(c); ok('still on after closing', (await txt(p, '#found')).includes('within 100 miles of where you are'));
  await c.setGeolocation({ latitude: 40.30, longitude: -83.07 }); await p.evaluate(() => { const d = Date.now; Date.now = () => d() + 120000; document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(400); ok('refreshes when you come back to it', (await rows(p))[0] === 'Delaware Under 1 mi', (await rows(p))[0]);
  await p.locator('#town').fill('findlay oh'); await p.locator('#hits li').first().tap(); await p.waitForTimeout(100); ok('town', (await rows(p))[0] === 'Hancock Under 1 mi' && (await txt(p, '#me')) === 'Use my location');
  await p.locator('#spot').tap(); await p.waitForTimeout(500); const [x, y] = await p.evaluate(() => { const d = document.querySelectorAll('.dot')[20]; d.style.display = ''; const b = d.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await p.touchscreen.tap(x, y); await p.waitForTimeout(150); ok('map tap', (await txt(p, '#found')).includes('your spot near Delaware'));
  await c.setGeolocation({ latitude: 28.5, longitude: -81.4 }); await p.locator('#me').tap(); await p.waitForTimeout(300); ok('far from Ohio', (await txt(p, '#hint')).includes('long way from Ohio') && (await txt(p, '#found')).includes('Delaware'));
  await p.locator('#nearoff').tap(); ok('turns off', (await rows(p)).length === 88); await c.close();
  const d = await phone({}, () => { Object.defineProperty(navigator, 'standalone', { value: true }); navigator.geolocation.getCurrentPosition = (a, b) => setTimeout(() => b({ code: 1 }), 50); }), q = await open(d); await q.locator('#nearon').tap(); await q.waitForTimeout(200); ok('refused location leaves other ways', (await txt(q, '#hint')).includes("didn't allow it") && await q.locator('#town').isVisible() && await q.locator('#me').isEnabled()); await q.locator('#nearin').scrollIntoViewIfNeeded(); await q.screenshot({ path: shots + '/p7.png' }); await d.close();
}
{ // the phone check page turns into the app, then works with no signal, then takes an update
  const c = await phone(); const old = { 'index.html': fs.readFileSync(fix('phone-check.html')), 'sw.js': fs.readFileSync(fix('phone-check-sw.js')) }; edit = (n, b) => old[n] || b;
  let p = await open(c, 900); ok('phone check page first', (await txt(p, 'h1')) === 'Phone check'); await p.close(); edit = null;
  p = await open(c, 1500); await p.close(); p = await open(c, 700); ok('second open shows the app', (await txt(p, 'h1')) === 'Ohio courthouses', await txt(p, 'h1')); await p.close();
  await c.setOffline(true); srv.closeAllConnections(); p = await open(c, 700); ok('opens with no signal', (await rows(p)).length === 88 && (await p.evaluate(() => document.querySelectorAll('.co').length)) === 88); await tapRow(p, '39053'); await p.locator('#mark').tap(); await p.waitForTimeout(150); await p.close(); p = await open(c, 600); ok('saves with no signal', (await txt(p, '#count')).startsWith('1')); await p.close(); await c.setOffline(false);
  edit = other('app-half'); p = await open(c, 1500); ok('half-finished release is ignored', !(await txt(p, '#note')).includes('new version') && (await p.evaluate(() => caches.keys())).includes(VERSION)); await p.close();
  edit = (n, b) => n === 'sw.js' ? other('app-next')(n, b) : n === 'index.html' ? String(b).replace(`content="${VERSION}"`, 'content="app-next"').replace('Ohio courthouses</h1>', 'Newer app</h1>') : b; p = await open(c, 1800);
  ok('offers the new version', (await txt(p, '#note')).startsWith('A new version is ready.') && (await txt(p, 'h1')) === 'Ohio courthouses', await txt(p, '#note')); await p.locator('#fresh').tap(); for (let i = 0; i < 40 && !(await txt(p, '#count').catch(() => '')).startsWith('1 '); i++) await p.waitForTimeout(100); await p.waitForTimeout(300); ok('reload switches, visits stay', (await txt(p, 'h1')) === 'Newer app' && (await txt(p, '#count')).startsWith('1'), await txt(p, 'h1') + ' / ' + await txt(p, '#count') + ' / ' + await txt(p, '#note')); edit = null; await c.close();
}
{ // two phones: merging a friend's file
  const A = await phone(), B = await phone(), a = await open(A), b = await open(B);
  const mark = async (p, f, note) => { await tapRow(p, f); await p.locator('#mark').tap(); await p.waitForTimeout(80); if (note) { await p.locator('#notes').fill(note); await p.locator('#notes').blur(); await p.waitForTimeout(80); } await p.locator('#x').tap(); };
  const pack = async (p, name) => { await p.locator('#zip').tap(); await p.waitForTimeout(300); const f = shots + '/' + name + '.zip'; fs.writeFileSync(f, Buffer.from(await p.evaluate(async () => [...new Uint8Array(await self.shared.at(-1).arrayBuffer())]))); return f; };
  const cls = (p, f) => p.locator(`path[data-f="${f}"]`).getAttribute('class'), mine = async () => JSON.stringify(await all(a, 'visits'));
  await mark(a, '39001', 'My note'); await mark(a, '39097', 'Mine at London');
  await mark(b, '39097', 'Theirs <img src=x onerror=alert(1)>\nsecond line'); await mark(b, '39043'); await tapRow(b, '39097'); await b.locator('#file').setInputFiles([fix('pic1.jpg'), fix('pic2.jpg')]); await b.waitForTimeout(900); await b.locator('#x').tap(); await tapRow(b, '39041'); await b.locator('#seen').tap(); await b.locator('#x').tap();
  const before = await mine(), one = await pack(b, 'sam1');
  ok('no friends yet: no second count', await a.locator('#goal').isHidden());
  await a.locator('#pal').setInputFiles(one); await a.waitForTimeout(300); ok('asks whose file it is', await a.locator('#whose').isVisible() && (await all(a, 'friends')).length === 0); await a.locator('#whose').scrollIntoViewIfNeeded(); await a.screenshot({ path: shots + '/f1.png' });
  await a.locator('#palname').fill('  Sam '); await a.locator('#palname').press('Enter'); await a.waitForTimeout(400);
  ok('merged', (await txt(a, '#met')) === "Merged Sam's file: 2 visits.", await txt(a, '#met')); ok('my visits are untouched', (await mine()) === before);
  ok('white for mine, gold for friends only', (await cls(a, '39097')) === 'co lit' && (await cls(a, '39043')) === 'co pal' && (await cls(a, '39001')) === 'co lit' && (await cls(a, '39005')) === 'co'); ok('both counts', (await txt(a, '#g-mine')) === '2 yours' && (await txt(a, '#g-all')) === '3 together' && (await txt(a, '#count')).startsWith('2'));
  ok('list names the friend', (await txt(a, '#rows button[data-f="39043"]')).includes('Sam') && (await txt(a, '#rows button[data-f="39097"]')).includes('also Sam')); await a.evaluate(() => scrollTo(0, 0)); await a.screenshot({ path: shots + '/f2.png' });
  await a.locator('#g-all').tap(); ok('counting together', (await txt(a, '#count')).startsWith('3') && (await txt(a, '#note')) === '85 to go.'); await a.locator('#t-done').tap(); ok('filter follows the count', (await rows(a)).length === 3); await a.locator('#g-mine').tap(); ok('and back', (await rows(a)).length === 2); await a.locator('#t-all').tap();
  await tapRow(a, '39097'); await a.waitForTimeout(300); ok('card shows both visits', (await a.locator('#notes').inputValue()) === 'Mine at London' && (await txt(a, '#pals')).includes('Sam, ') && (await txt(a, '#pals')).includes('Theirs <img src=x onerror=alert(1)>')); ok('their photos show', await a.evaluate(() => [...document.querySelectorAll('#pals img')].filter(i => i.naturalWidth > 0).length === 2)); await a.locator('#card').evaluate(e => e.scrollTop = 9999); await a.screenshot({ path: shots + '/f3.png' });
  await a.locator('#pals button').first().tap(); await a.waitForTimeout(150); ok("their photo opens, without Delete", await a.locator('#big').isVisible() && await a.locator('#bin').isHidden()); await a.locator('#shut').tap(); await a.locator('#x').tap();
  await tapRow(a, '39041'); ok('second building seen by a friend', (await txt(a, '#seenby')) === 'Seen by Sam.'); await a.locator('#x').tap();
  // their list changes, and a second file updates it without asking
  await tapRow(b, '39043'); await b.locator('#drop').tap(); await b.locator('#x').tap(); await mark(b, '39045'); await tapRow(b, '39097'); await b.waitForTimeout(150); await b.locator('#pics button').first().tap(); await b.locator('#bin').tap(); await b.locator('#bin').tap(); await b.locator('#x').tap(); const two = await pack(b, 'sam2');
  await a.locator('#pal').setInputFiles(two); await a.waitForTimeout(400); ok('next file updates the list', (await txt(a, '#met')) === "Merged Sam's file: 2 visits, 1 new, 1 removed." && (await cls(a, '39043')) === 'co' && (await cls(a, '39045')) === 'co pal' && (await all(a, 'photos')).length === 1, await txt(a, '#met')); ok('still untouched', (await mine()) === before);
  // whose file is it
  const own = await pack(a, 'own'); ok('my backup leaves friends out', !fs.readFileSync(own).includes('Sam') && !fs.readFileSync(own).includes('39045')); await a.locator('#pal').setInputFiles(own); await a.waitForTimeout(200); ok('own backup is not merged', (await txt(a, '#met')).startsWith("That's your own backup."));
  await a.locator('#old').setInputFiles(two); await a.waitForTimeout(200); ok("restoring a friend's file asks first", (await txt(a, '#told')).startsWith('That backup was made on another phone.') && (await mine()) === before); await a.locator('#istheirs').tap(); await a.waitForTimeout(400); ok('and can merge it instead', (await txt(a, '#met')).startsWith("Merged Sam's file") && (await mine()) === before, await txt(a, '#met'));
  const plain = shots + '/plain.json'; fs.writeFileSync(plain, JSON.stringify({ visits: [{ fips: '39007', visitedOn: '2026-01-05' }] })); await a.locator('#pal').setInputFiles(plain); await a.waitForTimeout(150); await a.locator('#palname').fill('sam'); await a.locator('#palok').tap(); await a.waitForTimeout(300); ok('same name replaces that list', (await all(a, 'friends')).length === 1 && (await txt(a, '#met')) === "Merged Sam's file: 1 visit, 1 new, 2 removed." && (await all(a, 'photos')).length === 0, await txt(a, '#met'));
  await a.locator('#pal').setInputFiles(plain); await a.waitForTimeout(150); await a.locator('#palname').fill('Alex'); await a.locator('#palok').tap(); await a.waitForTimeout(300); ok('second friend', (await all(a, 'friends')).length === 2 && (await txt(a, '#rows button[data-f="39007"]')).includes('Alex and Sam') || (await txt(a, '#rows button[data-f="39007"]')).includes('Sam and Alex'));
  for (const [n, x] of [['a picture', fix('pic2.jpg')], ['cut-off file', (() => { const f = shots + '/cut.zip'; fs.writeFileSync(f, fs.readFileSync(one).subarray(0, 9000)); return f; })()], ['damaged file', (() => { const f = shots + '/bad.zip', d = Buffer.from(fs.readFileSync(one)); d[60] ^= 255; fs.writeFileSync(f, d); return f; })()]]) { await a.locator('#pal').setInputFiles(x); await a.waitForTimeout(150); ok('refuses ' + n, (await txt(a, '#met')).includes("isn't a backup") && (await all(a, 'friends')).length === 2, await txt(a, '#met')); }
  // rename, reopen, remove
  await a.locator('#pallist button[aria-label="Rename Alex"]').tap(); await a.locator('#palname').fill('Alexis'); await a.locator('#palok').tap(); await a.waitForTimeout(150); await a.reload(); await a.waitForTimeout(500); ok('friends are there after closing', (await txt(a, '#pallist')).includes('Alexis') && (await txt(a, '#g-all')) === '3 together'); await a.locator('#friends').scrollIntoViewIfNeeded(); await a.screenshot({ path: shots + '/f4.png' });
  await a.locator('#pallist button[aria-label="Remove Alexis"]').tap(); ok('remove asks first', (await all(a, 'friends')).length === 2); await a.locator('#pallist button[aria-label="Remove for good Alexis"]').tap(); await a.waitForTimeout(150); await a.locator('#pallist button[aria-label="Remove Sam"]').tap(); await a.locator('#pallist button[aria-label="Remove for good Sam"]').tap(); await a.waitForTimeout(150); ok('removed, mine unchanged', (await all(a, 'friends')).length === 0 && await a.locator('#goal').isHidden() && (await mine()) === before);
  await A.close(); await B.close();
}
{ // a phone that already has visits from the first release
  const c = await phone(), p0 = await c.newPage(); await p0.route(url, r => r.fulfill({ contentType: 'text/html', body: '<p>x' })); await p0.goto(url);
  await p0.evaluate(() => new Promise(ok => { const r = indexedDB.open('courthouses', 1); r.onupgradeneeded = () => { for (const n of ['visits', 'photos', 'settings']) r.result.createObjectStore(n, { keyPath: 'id' }); }; r.onsuccess = () => { const t = r.result.transaction('visits', 'readwrite'); t.objectStore('visits').put({ id: '39001', visitedOn: '2026-01-02', notes: 'kept', photoIds: [], updatedAt: '2026-01-02T10:00:00.000Z' }); t.oncomplete = () => { r.result.close(); ok(); }; }; })); await p0.close();
  const p = await open(c); ok('visits from the first release are kept', (await txt(p, '#count')).startsWith('1') && (await visit(p, '39001')).notes === 'kept'); await p.locator('#pal').setInputFiles(shots + '/sam1.zip'); await p.waitForTimeout(150); await p.locator('#palname').fill('Sam'); await p.locator('#palok').tap(); await p.waitForTimeout(300); ok('and merging works there', (await txt(p, '#g-all')) === '3 together'); await c.close();
}
{ const c = await phone({ viewport: { width: 360, height: 640 }, colorScheme: 'dark' }), p = await open(c); await tapRow(p, '39047'); ok('360px fits', await p.evaluate(() => document.documentElement.scrollWidth <= 360)); await p.locator('#x').tap(); await p.locator('#zip').scrollIntoViewIfNeeded(); await p.screenshot({ path: shots + '/p8.png' }); await c.close(); }
{ const c = await phone({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (X11; CrOS x86_64) Chrome/140' }, null), p = await open(c); await p.locator('#rows button[data-f="39035"]').click(); await p.screenshot({ path: shots + '/p9.png' }); await p.locator('#mark').click(); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#x').click().then(() => p.locator('#zip').click())]); ok('computer downloads the backup', d.suggestedFilename() === `ohio-courthouse-backup-${day}.zip`); await c.close(); }
ok('no script errors', !errs.length, errs.join(' | '));
console.log(res.filter(Boolean).length + ' of ' + res.length + ' passed'); await br.close(); srv.close(); process.exit(res.every(Boolean) ? 0 : 1);
