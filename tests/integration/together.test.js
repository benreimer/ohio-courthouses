// Moments when two parts of the app meet: the menu, the open card and
// a save that is still going on.
import assert from 'node:assert/strict';
import {day, it, tempFile, until} from './phone.js';
import {readBackup} from '../../app/backup/backup.ts';

it('a visit that turns out not to fit on the phone is not in a backup made at the same moment', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.county('39013');
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    document.querySelector('#mark').click();
    document.querySelector('#zip').click();
  });
  await until(() => app.page.evaluate(() => self.shared.length), 1, 'backup shared');
  await app.see('#say', /out of storage/);
  await app.count(1);
  const b = await app.shared();
  const {data} = readBackup(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.deepEqual(
    data.visits.map(v => v.place),
    ['39001'],
  );
});
it('a restore shows on the card that is open behind the menu', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  await app.$('#notes').fill('Mine');
  await app.$('#notes').blur();
  await until(async () => (await app.visit('39097')).notes, 'Mine');
  assert.equal(await app.$('#date').inputValue(), day);
  await app.give(
    '#old',
    tempFile('newer.json', {
      visits: [
        {
          fips: '39097',
          visitedOn: '2026-01-05',
          notes: 'From the file',
          updatedAt: '2199-01-01T00:00:00.000Z',
        },
      ],
    }),
  );
  await app.see('#told', /1 visit updated/);
  await app.$('#menuoff').tap();
  assert.deepEqual(
    [await app.$('#date').inputValue(), await app.$('#notes').inputValue()],
    ['2026-01-05', 'From the file'],
  );
  assert.match(await app.line('39097'), /Jan 5, 2026/);
});
it("a removed friend's pictures are let go", async ({phone}) => {
  const sam = await (await phone()).open();
  await sam.mark('39097');
  await sam.county('39097');
  await sam.addPhotos('pic1.jpg', 'pic2.jpg');
  const file = await sam.backup('sam.zip');
  const p = await phone();
  await p.addInitScript(() => {
    self.pictures = new Set();
    const {createObjectURL: make, revokeObjectURL: drop} = URL;
    URL.createObjectURL = x => {
      const u = make.call(URL, x);
      self.pictures.add(u);
      return u;
    };
    URL.revokeObjectURL = u => {
      self.pictures.delete(u);
      drop.call(URL, u);
    };
  });
  const app = await p.open();
  const held = () => app.page.evaluate(() => self.pictures.size);
  await app.merge(file, 'Sam');
  await app.county('39097');
  await until(() => app.pictures('#pals'), 2);
  assert.equal(await held(), 2);
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.yes();
  await app.see('#met', /^Removed Sam/);
  await until(held, 0, 'none held in memory');
  assert.equal(await app.$('#pals').isVisible(), false);
  assert.deepEqual(await app.stored('photos'), []);
});
