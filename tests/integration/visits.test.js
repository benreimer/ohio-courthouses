import assert from 'node:assert/strict';
import {ANDROID, day, it, tempFile, until} from './phone.js';

it('starts empty, with all 88 counties', async ({phone}) => {
  const app = await (await phone()).open();
  await app.count(0);
  assert.equal((await app.rows()).length, 88);
  assert.equal(await app.$('.co').count(), 88);
  await app.see('#note', "Tap a county once you've seen its courthouse.");
});
it('tapping the map opens that county, and marking it counts it', async ({phone}) => {
  const app = await (await phone()).open();
  const [x, y] = await app.page.evaluate(() => {
    const b = document.querySelector('path[data-f="39049"]').getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  });
  await app.page.touchscreen.tap(x, y);
  await app.see('#who', 'Franklin County Courthouse');
  await app.tap('#mark');
  await app.count(1);
  await app.see('#note', '87 to go.');
  await until(async () => (await app.visit('39049'))?.visitedOn, day);
  assert.equal(await app.color('39049'), 'co lit');
  assert.equal(await app.color('39001'), 'co');
});
it('removing a visit can be undone', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049', 'Keep me');
  await app.county('39049');
  await app.tap('#drop');
  await app.yes();
  await app.count(0);
  await until(() => app.visit('39049'), undefined);
  await app.tap('#back');
  await app.count(1);
  await until(async () => (await app.visit('39049'))?.notes, 'Keep me');
});
it('the date can be changed, but not to the future', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.county('39049');
  await app.$('#date').fill('2024-05-11');
  await app.$('#date').blur();
  await until(async () => (await app.visit('39049')).visitedOn, '2024-05-11');
  await app.$('#date').fill('2199-01-01');
  await app.$('#date').blur();
  await app.see('#say', /future/);
  assert.equal((await app.visit('39049')).visitedOn, '2024-05-11');
  await app.tap('#x');
  assert.match(await app.line('39049'), /May 11, 2024/);
});
it('a courthouse can be logged with an earlier date', async ({phone}) => {
  const app = await (await phone()).open();
  await app.county('39049');
  await app.$('#date').fill('2020-07-04');
  await app.$('#date').blur();
  await app.tap('#mark');
  await until(async () => (await app.visit('39049'))?.visitedOn, '2020-07-04');
});
it('notes save when the card closes, after a pause, and when the app is put away', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  const note = async () => (await app.visit('39097')).notes;
  await app.county('39097');
  await app.$('#notes').fill('One');
  await app.tap('#x');
  await until(note, 'One', 'closing the card');
  await app.county('39097');
  await app.$('#notes').fill('Two');
  await until(note, 'Two', 'a pause in typing');
  await app.$('#notes').fill('Three');
  await app.page.evaluate(() => dispatchEvent(new Event('pagehide')));
  await until(note, 'Three', 'leaving the app', 900);
});
it('a second building is saved, but not counted', async ({phone}) => {
  const app = await (await phone()).open();
  await app.county('39041');
  await app.tap('#seen');
  await until(async () => (await app.visit('39041-2'))?.visitedOn, day);
  await app.count(0);
  await app.see('#seen', /^Seen /);
  await app.tap('#seen');
  await until(() => app.visit('39041-2'), undefined);
  await app.see('#seen', 'Mark this one seen');
  await app.tap('#x');
  await app.county('39001');
  assert.equal(await app.$('#also').isVisible(), false);
});
it('everything is still there after closing the app', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.mark('39097', 'Clock tower');
  await app.county('39041');
  await app.tap('#seen');
  await until(() => app.visit('39041-2'), Boolean);
  await app.close();
  app = await p.open();
  await app.count(1);
  assert.match(await app.line('39097'), /London · notes/);
  await app.county('39097');
  assert.equal(await app.$('#notes').inputValue(), 'Clock tower');
  await app.tap('#x');
  await app.county('39041');
  await app.see('#seen', /^Seen /);
});
it('directions open in the chosen maps app, and the choice is remembered', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.county('39041');
  const link = () => app.$('#go').getAttribute('href');
  assert.equal(
    await link(),
    'https://maps.apple.com/?daddr=91%20N%20Sandusky%20St%2C%20Delaware%2C%20OH%2043015',
  );
  const other = () => app.$('#go2').getAttribute('href');
  await app.$('#app').selectOption('google');
  // each with the ID of its own building
  const google =
    /^https:\/\/www\.google\.com\/maps\/.*Delaware.*&destination_place_id=(ChIJ.{23})$/;
  const [, main] = (await link()).match(google);
  const [, second] = (await other()).match(google);
  assert.notEqual(main, second);
  await app.$('#app').selectOption('waze');
  assert.match(await link(), /^https:\/\/waze\.com\/ul\?ll=40\.3\d+%2C-83\.0\d+&navigate=yes$/);
  assert.match(await other(), /^https:\/\/waze\.com\/ul\?q=117%20N%20Union.*&navigate=yes$/);
  await until(
    async () => (await app.stored('settings')).find(s => s.id === 'mapsApp')?.value,
    'waze',
  );
  await app.close();
  app = await p.open();
  await app.county('39041');
  assert.match(await link(), /^https:\/\/waze\.com/);
  app = await (await phone({userAgent: ANDROID})).open();
  await app.county('39041');
  assert.match(
    await app.$('#go').getAttribute('href'),
    /google/,
    'Android starts with Google Maps',
  );
});
it('visiting all 88 is noticed', async ({phone}) => {
  const app = await (await phone()).open();
  const visits = Array.from({length: 88}, (_, i) => ({
    fips: String(39001 + i * 2),
    visitedOn: '2026-01-05',
  }));
  await app.give('#old', tempFile('all.json', {visits}));
  await app.count(88);
  await until(() => app.$('path.lit').count(), 88);
  await app.backup();
  await app.see('#note', 'You have visited every one.');
});
it('when the phone is full, a visit is not counted and the note stays on screen', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.page.evaluate(() => {
    self.realPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await app.county('39013');
  await app.tap('#mark');
  await app.see('#say', /out of storage/);
  await app.count(1);
  await app.tap('#x');
  await app.county('39001');
  await app.$('#notes').fill('Do not lose me');
  await app.$('#notes').blur();
  await app.see('#say', /out of storage/);
  assert.equal(await app.$('#notes').inputValue(), 'Do not lose me');
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.put = self.realPut;
  });
  await app.$('#notes').fill('Do not lose me!');
  await app.$('#notes').blur();
  await until(async () => (await app.visit('39001')).notes, 'Do not lose me!');
});
it('a save that failed is told on its own county, and not on the next one', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await app.county('39013');
  await app.tap('#mark');
  await app.see('#say', /out of storage/);
  await app.tap('#x');
  await app.see('#note', /out of storage/, 'the top of the screen still says it');
  await app.county('39001');
  await app.see('#say', 'Saved.');
  await app.tap('#x');
  await app.county('39003');
  await app.see('#say', '');
  await app.tap('#x');
  await app.county('39013');
  await app.see('#say', /out of storage/, 'and so does its own card');
});
it('a database that iOS dropped is opened again', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.county('39001');
  await app.page.evaluate(() => {
    const real = IDBDatabase.prototype.transaction;
    let n = 0;
    IDBDatabase.prototype.transaction = function (...a) {
      if (!n++) throw new DOMException('gone', 'InvalidStateError');
      return real.apply(this, a);
    };
  });
  await app.$('#notes').fill('Still here');
  await app.$('#notes').blur();
  await until(async () => (await app.visit('39001')).notes, 'Still here');
  await app.see('#say', 'Saved.');
});
