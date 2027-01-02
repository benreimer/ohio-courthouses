import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixture, it, tempFile, until} from './phone.js';
const NASTY = 'Theirs <img src=x onerror=alert(1)>\nsecond line';
async function pair(phone) {
  // two phones: mine, and Sam's, with one courthouse in common
  const me = await (await phone()).open();
  const sam = await (await phone()).open();
  await me.mark('39001', 'My note');
  await me.mark('39097', 'Mine at London');
  await sam.mark('39097', NASTY);
  await sam.mark('39043');
  await sam.county('39097');
  await sam.addPhotos('pic1.jpg', 'pic2.jpg');
  await sam.tap('#x');
  await sam.county('39041');
  await sam.tap('#seen');
  await until(() => sam.visit('39041-2'), Boolean);
  await sam.tap('#x');
  return {me, sam, mine: await me.stored('visits'), file: await sam.backup('sam.zip')};
}
it("merging shows a friend's visits next to yours, and never changes yours", async ({phone}) => {
  const {me, mine, file} = await pair(phone);
  assert.equal(await me.$('#goal').isVisible(), false, 'one count until there is a friend');
  await me.give('#pal', file);
  await me.see('#palask', 'Whose file is this?');
  assert.deepEqual(await me.stored('friends'), []);
  await me.$('#palname').fill('  Sam ');
  await me.$('#palname').press('Enter');
  await me.see('#met', "Merged Sam's file: 2 visits.");
  assert.deepEqual(await me.stored('visits'), mine);
  assert.deepEqual(
    await Promise.all(['39097', '39001', '39043', '39005'].map(f => me.color(f))),
    ['co both gold', 'co lit', 'co pal gold', 'co'],
    'white for mine, gold for only theirs, and stripes for both',
  );
  assert.match(await me.line('39043'), /Sam/);
  assert.match(await me.line('39097'), /also Sam/);
  await me.county('39097');
  assert.equal(await me.$('#notes').inputValue(), 'Mine at London');
  await me.see(
    '#pals',
    t => t.includes('Sam, ') && t.includes(NASTY.split('\n')[0]),
    'their note, as plain text',
  );
  await until(() => me.pictures('#pals'), 2);
  await me.tap('#pals button >> nth=0');
  await until(() => me.$('#big').isVisible(), true);
  assert.equal(await me.$('#bin').isVisible(), false, "a friend's photo can't be deleted here");
  await me.tap('#shut');
  await me.tap('#x');
  await me.county('39041');
  await me.see('#seenby', 'Seen by Sam.');
});
it('counting yours, or together', async ({phone}) => {
  const {me, file} = await pair(phone);
  await me.merge(file, 'Sam');
  await me.see('#g-mine', '2 yours');
  await me.see('#g-all', '3 together');
  await me.count(2);
  await me.tap('#g-all');
  await me.count(3);
  await me.see('#note', '85 to go.');
  await me.tap('#t-done');
  assert.equal((await me.rows()).length, 3);
  await me.tap('#g-mine');
  await me.count(2);
  assert.equal((await me.rows()).length, 2);
});
it('the next file from the same friend updates their list without asking', async ({phone}) => {
  const {me, sam, mine, file} = await pair(phone);
  await me.merge(file, 'Sam');
  assert.equal((await me.stored('photos')).length, 2);
  await sam.county('39043');
  await sam.tap('#drop');
  await sam.yes();
  await sam.count(1);
  await sam.tap('#x');
  await sam.mark('39045');
  await sam.county('39097');
  await until(() => sam.pictures('#pics'), 2);
  await sam.tap('#pics button >> nth=0');
  await sam.tap('#bin');
  await sam.yes();
  await until(async () => (await sam.stored('photos')).length, 1);
  await sam.tap('#x');
  assert.equal(
    await me.merge(await sam.backup('sam2.zip')),
    "Merged Sam's file: 2 visits, 1 new, 1 removed.",
  );
  assert.equal(await me.color('39043'), 'co');
  assert.equal(await me.color('39045'), 'co pal gold');
  assert.equal((await me.stored('photos')).length, 1);
  assert.deepEqual(await me.stored('visits'), mine);
  await me.county('39097');
  await until(() => me.pictures('#pals'), 1, 'the photo that is left');
});
it('your backup leaves friends out, and your own file is not merged', async ({phone}) => {
  const {me, file} = await pair(phone);
  await me.merge(file, 'Sam');
  const own = await me.backup('own.zip');
  assert.equal(fs.readFileSync(own).includes('Sam'), false);
  assert.equal(fs.readFileSync(own).includes('39043'), false);
  await me.give('#pal', own);
  await me.see('#met', /^That's your own backup\./);
  assert.equal((await me.stored('friends')).length, 1);
});
it("a friend's file given to Restore can be merged instead", async ({phone}) => {
  const {me, mine, file} = await pair(phone);
  await me.give('#old', file);
  await me.see('#told', /^That backup was made on another phone\./);
  assert.deepEqual(await me.stored('visits'), mine);
  await me.tap('#istheirs');
  await me.$('#palname').fill('Sam');
  await me.tap('#palok');
  await me.see('#met', "Merged Sam's file: 2 visits.");
  assert.deepEqual(await me.stored('visits'), mine);
});
const SAM = 'u-1111111111111111';
const list = (name, codes) =>
  tempFile(name, {owner: SAM, visits: codes.map(fips => ({fips, visitedOn: '2026-01-05'}))});
const theirs = async app => (await app.stored('friends')).map(f => [f.name, Object.keys(f.visits)]);
it('renaming a friend keeps what was merged while the name was being typed', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.merge(list('sam1.json', ['39001']), 'Sam');
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  await app.give('#old', list('sam2.json', ['39001', '39003', '39005']));
  await app.tap('#istheirs');
  await app.see('#met', "Merged Sam's file: 3 visits, 2 new.");
  await app.$('#palname').fill('Samuel');
  await app.tap('#palok');
  await app.see('#pallist', /Samuel\s*3 visits/);
  assert.deepEqual(await theirs(app), [['Samuel', ['39001', '39003', '39005']]]);
  await app.close();
  app = await p.open();
  await app.see('#g-all', '3 together');
});
it('a friend removed while their name was being changed stays removed', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.merge(list('sam1.json', ['39001']), 'Sam');
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.yes();
  await app.see('#met', /^Removed Sam's visits/);
  await until(() => app.$('#palform').isVisible(), false, 'there is nobody left to rename');
  assert.deepEqual(await theirs(app), []);
  await app.close();
  app = await p.open();
  assert.equal(await app.$('#goal').isVisible(), false);
  assert.deepEqual(await theirs(app), []);
});
it('several friends, known by name when the file has no id', async ({phone}) => {
  const {me, file} = await pair(phone);
  const plain = tempFile('plain.json', {visits: [{fips: '39007', visitedOn: '2026-01-05'}]});
  await me.merge(file, 'Sam');
  assert.equal(
    await me.merge(plain, 'sam'),
    "Merged Sam's file: 1 visit, 1 new, 2 removed.",
    'the same name replaces that list',
  );
  assert.deepEqual(await me.stored('photos'), []);
  await until(() => me.$('#pallist li').count(), 1);
  await me.give('#pal', plain);
  await me.$('#palname').fill('Alex');
  await me.tap('#palok');
  await until(() => me.$('#pallist li').count(), 2);
  assert.match(await me.line('39007'), /Sam and Alex|Alex and Sam/);
});
it('files that are not backups are refused', async ({phone}) => {
  const {me, file} = await pair(phone);
  const whole = fs.readFileSync(file);
  const bad = Buffer.from(whole);
  bad[60] ^= 255;
  for (const f of [
    fixture('pic2.jpg'),
    tempFile('cut.zip', whole.subarray(0, 9000)),
    tempFile('bad.zip', bad),
  ]) {
    await me.give('#pal', f);
    await me.see(
      '#met',
      t => t.includes(f.split('/').at(-1)) && t.includes("isn't a backup this app can read"),
      f,
    );
  }
  await me.give('#pal', tempFile('empty.json', {visits: []}));
  await me.$('#palname').fill('Kit');
  await me.tap('#palok');
  await me.see('#met', 'There are no visits in that file, so nothing was merged.');
  assert.deepEqual(await me.stored('friends'), []);
});
it('friends can be renamed and removed, and are there after closing', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.mark('39001');
  const mine = await app.stored('visits');
  await app.merge(
    tempFile('sam.json', {visits: [{fips: '39007', visitedOn: '2026-01-05'}]}),
    'Sam',
  );
  await app.merge(
    tempFile('kit.json', {visits: [{fips: '39009', visitedOn: '2026-01-05'}]}),
    'Kit',
  );
  await until(() => app.$('#pallist li').count(), 2);
  await app.tap('#pallist button[aria-label="Edit Kit"]');
  await app.$('#palname').fill('sam');
  await app.tap('#palok');
  await app.see('#palhint', 'You already have a friend called Sam.');
  await app.$('#palname').fill('Kitty');
  await app.tap('#palok');
  await app.see('#pallist', /Kitty/);
  await app.tap('#g-all');
  await until(async () => (await app.stored('settings')).find(s => s.id === 'goal')?.value, 'all');
  await app.close();
  app = await p.open();
  await app.see('#pallist', /Kitty/);
  await app.count(3);
  for (const n of ['Kitty', 'Sam']) {
    const left = (await app.stored('friends')).length;
    await app.tap(`#pallist button[aria-label="Remove ${n}"]`);
    assert.equal((await app.stored('friends')).length, left, 'asks first');
    await app.yes();
    await app.see('#met', `Removed ${n}'s visits. Yours are unchanged.`);
  }
  await app.count(1);
  assert.deepEqual(await app.stored('visits'), mine);
  assert.equal(await app.$('#goal').isVisible(), false);
});
it('removing a friend deletes their photos, not yours', async ({phone}) => {
  const {me, file} = await pair(phone);
  await me.county('39097');
  await me.addPhotos('pic1.jpg');
  await me.tap('#x');
  const mine = (await me.stored('photos')).map(p => p.id);
  await me.merge(file, 'Sam');
  assert.equal((await me.stored('photos')).length, 3);
  await me.tap('#pallist button[aria-label="Remove Sam"]');
  await me.yes();
  await me.see('#met', /^Removed Sam/);
  assert.deepEqual(
    (await me.stored('photos')).map(p => p.id),
    mine,
  );
});
it('when the phone is full, friends stay as they were and the app says so', async ({phone}) => {
  const app = await (await phone()).open();
  const sam = tempFile('sam.json', {visits: [{fips: '39007', visitedOn: '2026-01-05'}]});
  await app.merge(sam, 'Sam');
  const before = await app.stored('friends');
  await app.page.evaluate(() => {
    for (const what of ['put', 'delete']) {
      const real = IDBObjectStore.prototype[what];
      IDBObjectStore.prototype[what] = function (x) {
        if (this.name === 'friends') {
          this.transaction.abort();
          throw new DOMException('full', 'QuotaExceededError');
        }
        return real.call(this, x);
      };
    }
  });
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  await app.$('#palname').fill('Kit');
  await app.tap('#palok');
  await app.see('#palhint', "That didn't save: the phone is out of storage.");
  await app.see('#pallist', /Sam/);
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.see('#met', '');
  await app.yes();
  await app.see('#met', "That didn't save: the phone is out of storage.");
  await app.see('#pallist', /Sam/);
  await app.give(
    '#pal',
    tempFile('alex.json', {visits: [{fips: '39009', visitedOn: '2026-01-05'}]}),
  );
  await app.$('#palname').fill('Alex');
  await app.tap('#palok');
  await app.see('#palhint', 'The phone is out of storage, so nothing was merged.');
  assert.equal(await app.$('#pallist li').count(), 1);
  assert.deepEqual(await app.stored('friends'), before);
});
it('a friend needs a name', async ({phone}) => {
  const app = await (await phone()).open();
  await app.give(
    '#pal',
    tempFile('sam.json', {visits: [{fips: '39007', visitedOn: '2026-01-05'}]}),
  );
  await app.$('#palname').fill('   ');
  await app.tap('#palok');
  assert.equal(
    await app.page.evaluate(() => document.activeElement.id),
    'palname',
    'back in the box',
  );
  assert.deepEqual(await app.stored('friends'), []);
  await app.tap('#palno');
  assert.equal(await app.$('#palform').count(), 0);
  assert.deepEqual(await app.stored('friends'), []);
});
// the phone is out of storage for friends, until self.room is called
const fill = app =>
  app.page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    self.room = () => (IDBObjectStore.prototype.put = put);
    IDBObjectStore.prototype.put = function (...a) {
      if (this.name === 'friends') throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, a);
    };
  });
it('a name that could not be saved is still there to try again', async ({phone}) => {
  const {me, file} = await pair(phone);
  await me.merge(file, 'Sam');
  await fill(me);
  await me.$('#pallist button').first().tap();
  await me.$('#palname').fill('Samantha Jones');
  await me.$('#palform input[value="purple"]').check();
  await me.tap('#palok');
  await me.see('#palhint', "That didn't save: the phone is out of storage.");
  assert.equal(await me.$('#palname').inputValue(), 'Samantha Jones');
  assert.equal(await me.$('#palform input[value="purple"]').isChecked(), true, 'the color too');
  assert.match(await me.$('#pallist').innerText(), /^Sam\n/, 'nothing has changed yet');
  await me.page.evaluate(() => self.room());
  await me.tap('#palok');
  await until(() => me.$('#palform').count(), 0);
  await me.see('#pallist', /^Samantha Jones\n/);
  const [{name, color}] = await me.stored('friends');
  assert.deepEqual([name, color], ['Samantha Jones', 'purple']);
});
it("a friend's file that could not be merged is still there to try again, with their name", async ({
  phone,
}) => {
  const {me, file} = await pair(phone);
  await fill(me);
  await me.give('#pal', file);
  await me.see('#palask', 'Whose file is this?');
  await me.$('#palname').fill('Samantha');
  await me.tap('#palok');
  await me.see('#palhint', 'The phone is out of storage, so nothing was merged.');
  assert.equal(await me.$('#palname').inputValue(), 'Samantha');
  assert.deepEqual(await me.stored('friends'), []);
  await me.page.evaluate(() => self.room());
  await me.tap('#palok');
  await me.see('#met', "Merged Samantha's file: 2 visits.");
  await until(() => me.$('#palform').count(), 0);
});
it('a file without visits is no use to try again, so the form for its name closes', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.give('#pal', tempFile('empty.json', JSON.stringify({visits: []})));
  await app.see('#palask', 'Whose file is this?');
  await app.$('#palname').fill('Kit');
  await app.tap('#palok');
  await app.see('#met', 'There are no visits in that file, so nothing was merged.');
  await until(() => app.$('#palform').count(), 0);
});
it('a form that is opened while another name is still being saved stays open', async ({phone}) => {
  const app = await (await phone()).open();
  const file = (name, fips) => tempFile(name, {visits: [{fips, visitedOn: '2026-01-05'}]});
  await app.merge(file('sam.json', '39007'), 'Sam');
  await app.merge(file('kit.json', '39009'), 'Kit');
  await app.page.evaluate(() => {
    // the phone takes its time, until self.done
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) {
      const wait = () => {
        if (!self.done) this.get('nobody').onsuccess = wait;
      };
      if (this.name === 'friends') wait();
      return put.apply(this, a);
    };
  });
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  await app.$('#palname').fill('Samuel');
  await app.tap('#palok');
  await app.tap('#pallist button[aria-label="Edit Kit"]');
  await app.$('#palname').fill('Kitty');
  await app.page.evaluate(() => (self.done = true));
  await app.see('#pallist', /Samuel/);
  assert.equal(await app.$('#palname').inputValue(), 'Kitty');
  await app.tap('#palok');
  await app.see('#pallist', /Kitty/);
  await until(() => app.$('#palform').count(), 0);
});
