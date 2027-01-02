import assert from 'node:assert/strict';
import fs from 'node:fs';
import {day, fixture, it, named, pause, statehouse, tempFile, until} from './phone.js';
import {readBackup} from '../../app/backup/backup.ts';
import {FORMAT} from '../../app/backup/backupKinds.ts';
const open = f => {
  const b = fs.readFileSync(f);
  return readBackup(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
// what it says once a file is made
const told = (first, kind, ending) =>
  new RegExp(`^${first} Suggested name: ${named(kind, ending).source.slice(1, -1)}\\.$`);
async function filled(app) {
  // two visits, one with a note and two photos, and a second building
  await app.mark('39049');
  await app.mark('39097', 'Clock tower, "Lady Justice"\n=great');
  await app.county('39097');
  await app.addPhotos('pic1.jpg', 'pic2.jpg');
  await app.tap('#x');
  await app.county('39041');
  await app.tap('#seen');
  await until(() => app.visit('39041-2'), Boolean);
  await app.tap('#x');
}
it('a backup holds visits, notes, second buildings and photos, but no location', async ({
  phone,
}) => {
  const app = await (await phone({permissions: ['geolocation'], geolocation: statehouse})).open();
  assert.equal(await app.$('#zip').isDisabled(), true, 'nothing to back up yet');
  await filled(app);
  await app.tap('#nearon');
  await app.see('#found', /where you are/);
  await app.tap('#nearoff');
  await app.see('#kept', 'No backup yet.');
  const {data, zip, owner} = open(await app.backup());
  const v = f => data.visits.find(v => v.place === f);
  assert.match(owner, /^u-/);
  assert.deepEqual(
    data.visits.map(v => v.place),
    ['39041', '39049', '39097'],
  );
  assert.equal(v('39097').notes, 'Clock tower, "Lady Justice"\n=great');
  assert.equal(v('39041').secondBuilding.seenOn, day);
  assert.equal(zip.size, 3);
  for (const p of v('39097').photos) assert.ok(zip.get(p.file).length > 1000);
  assert.doesNotMatch(JSON.stringify(data), /lat|lng|near|39\.96/);
  await app.see('#told', told('Backup made.', 'backup', 'zip'));
  await app.see('#kept', /^Last backup today at .+ Nothing has changed since\.$/);
  await app.mark('39001');
  await app.see('#kept', /1 visit has changed since\.$/);
});
it('closing the share sheet is not a backup, and a slow one asks for another tap', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  const fail = n =>
    app.page.evaluate(n => {
      self.shareFails = n;
    }, n);
  await fail('AbortError');
  await app.tap('#zip');
  await app.see('#told', 'Nothing was saved.');
  await app.see('#kept', 'No backup yet.');
  await fail('NotAllowedError');
  await app.tap('#zip');
  await app.see('#zip', 'Save backup file');
  await app.tap('#zip');
  await app.see('#told', /^Backup made\./);
  await app.see('#zip', 'Back up');
});
it('a backup that fails partway says so, counts as nothing, and works the next time', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await filled(app);
  await app.page.evaluate(() => {
    const real = IDBObjectStore.prototype.get;
    let n = 0;
    self.broken = true;
    IDBObjectStore.prototype.get = function (id) {
      // the first photo is fine. The app tries the second one twice
      if (self.broken && this.name === 'photos' && ++n > 1)
        throw new DOMException('x', 'UnknownError');
      return real.call(this, id);
    };
  });
  await app.tap('#zip');
  await app.see(
    '#told',
    "The backup couldn't be made. Close the app, open it again and retry.",
    'the second photo could not be read',
  );
  await app.see('#zip', 'Back up');
  await app.see('#kept', 'No backup yet.');
  assert.equal(await app.page.evaluate(() => self.shared.length), 0, 'half a backup is not shared');
  await app.page.evaluate(() => {
    self.broken = false;
  });
  assert.equal(open(await app.backup()).zip.size, 3);
  await app.see('#kept', /^Last backup today/);
});
it('the second tap saves the file that was already made, and the app knows what came after it', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.page.evaluate(() => {
    self.shareFails = 'NotAllowedError';
  });
  await app.tap('#zip');
  await app.see('#zip', 'Save backup file');
  await app.mark('39097');
  await app.tap('#zip');
  await app.see('#told', /^Backup made\./);
  assert.deepEqual(
    open(tempFile('second.zip', await app.shared())).data.visits.map(v => v.place),
    ['39049'],
  );
  await app.see('#kept', /1 visit has changed since\.$/);
});
it('a visit restored after a backup still has to be backed up, also after closing the app', async ({
  phone,
}) => {
  const p = await phone();
  let app = await p.open();
  await app.mark('39049');
  await app.backup();
  await app.see('#kept', /Nothing has changed since\.$/);
  const visits = ['39001', '39003', '39005', '39007', '39009'].map(fips => ({
    fips,
    visitedOn: '2020-01-05',
    updatedAt: '2020-01-05T12:00:00.000Z',
  }));
  await app.give('#old', tempFile('old-phone.json', {visits}));
  await app.see('#told', '5 visits added.');
  await app.see('#kept', /5 visits have changed since\.$/);
  await app.close();
  app = await p.open();
  await app.see('#note', /^5 visits aren't backed up\./);
  await app.see('#kept', /5 visits have changed since\.$/);
  assert.equal(open(await app.backup()).data.visits.length, 6);
  await app.see('#kept', /Nothing has changed since\.$/);
  await app.see('#note', '82 to go.');
});
// a share sheet as a phone has it: one at a time, and it stays until someone closes it
const oneSheet = app =>
  app.page.evaluate(() => {
    self.sheets = [];
    self.downloads = [];
    let up = false;
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: ({files}) => {
        if (up) return Promise.reject(new DOMException('x', 'InvalidStateError'));
        up = true;
        return new Promise((ok, no) => {
          self.sheets.push({
            name: files[0].name,
            close(saved) {
              up = false;
              if (saved) ok();
              else no(new DOMException('x', 'AbortError'));
            },
          });
        });
      },
    });
    HTMLAnchorElement.prototype.click = function () {
      self.downloads.push(this.download);
    };
  });
const files = app =>
  app.page.evaluate(() => ({
    sheets: self.sheets.map(s => s.name.split('.').at(-1)),
    downloads: self.downloads,
  }));
const press = (app, ...ids) =>
  app.page.evaluate(ids => {
    for (const id of ids) document.getElementById(id).click();
  }, ids);
const shut = (app, saved) => app.page.evaluate(saved => self.sheets.at(-1).close(saved), saved);
it('while one file is on its way out, the other button waits, so nothing counts as saved that was not', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await oneSheet(app);
  await app.reach('#zip');
  const [zip, csv] = ['zip', 'csv'];
  await press(app, 'zip', 'csv');
  await until(async () => (await files(app)).sheets, [zip], 'only the backup is shared');
  await press(app, 'csv', 'zip');
  await pause(100);
  assert.deepEqual(await files(app), {sheets: [zip], downloads: []});
  assert.doesNotMatch(await app.text('#told'), /made\./);
  await shut(app, false);
  await app.see('#told', 'Nothing was saved.');
  await app.see('#kept', 'No backup yet.');
  await press(app, 'csv', 'csv', 'zip');
  await until(async () => (await files(app)).sheets, [zip, csv], 'then only the spreadsheet');
  await pause(100);
  assert.deepEqual(await files(app), {sheets: [zip, csv], downloads: []});
  await shut(app, true);
  await app.see('#told', /^Spreadsheet made\./);
  await app.see('#kept', 'No backup yet.');
  await press(app, 'zip');
  await until(async () => (await files(app)).sheets, [zip, csv, zip]);
  await shut(app, true);
  await app.see('#told', /^Backup made\./);
  await app.see('#kept', /^Last backup today/);
});
it('a spreadsheet the phone turns down is asked for again, and only then downloaded', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  const refuse = () =>
    app.page.evaluate(() => {
      self.shareFails = 'NotAllowedError';
    });
  await refuse();
  await app.tap('#csv');
  await app.see('#told', 'Your spreadsheet is ready. Tap Spreadsheet (CSV) again.');
  await refuse();
  const download = app.page.waitForEvent('download');
  await app.tap('#csv');
  assert.match((await download).suggestedFilename(), named('visits', 'csv'));
  await app.see('#told', /^Spreadsheet made\./);
});
it('five visits without a backup brings a reminder', async ({phone}) => {
  const app = await (await phone()).open();
  for (const f of ['39001', '39003', '39005', '39007']) await app.mark(f);
  await app.see('#note', '84 to go.');
  await app.mark('39009');
  await app.see('#note', /^5 visits aren't backed up\./);
  await app.tap('#backup');
  await until(
    () =>
      app.$('#zip').evaluate(e => {
        const r = e.getBoundingClientRect();
        return r.top > 0 && r.bottom < innerHeight;
      }),
    true,
    'Back up is on screen',
  );
  await app.backup();
  await app.see('#note', '83 to go.');
});
it('the spreadsheet', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097', 'Clock tower, "Lady Justice"\n=great');
  await app.tap('#csv');
  await app.see('#told', told('Spreadsheet made.', 'visits', 'csv'));
  const t = (await app.shared()).toString();
  assert.match(t, /^\ufeffCounty,Place,Kind,/);
  assert.ok(
    t.includes(
      `Madison,Madison County Courthouse,Courthouse,"1 N Main St, London, OH 43140",${day},"Clock tower, ""Lady Justice""\n=great",0,,`,
    ),
    t,
  );
});
it('a backup saved under another name restores and merges just the same', async ({phone}) => {
  const a = await (await phone()).open();
  await a.mark('39049');
  const file = await a.backup("Grandma's trips (copy 2).zip");
  assert.doesNotMatch(await a.text('#told'), /Grandma/);
  const b = await (await phone()).open();
  await b.give('#old', file);
  await b.tap('#ismine');
  await b.see('#told', '1 visit added.');
  const c = await (await phone()).open();
  assert.match(await c.merge(file, 'Sam'), /^Merged Sam's file: 1 visit\./);
});
it('the buttons that make a file look turned off until there is a visit to put in it', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  const looks = () =>
    app.page.evaluate(() =>
      ['zip', 'csv'].map(id => {
        const b = document.getElementById(id);
        return [b.disabled, getComputedStyle(b).opacity < 0.75];
      }),
    );
  await app.tap('#menuon');
  assert.deepEqual(await looks(), [
    [true, true],
    [true, true],
  ]);
  await app.mark('39049');
  await app.tap('#menuon');
  assert.deepEqual(await looks(), [
    [false, false],
    [false, false],
  ]);
});
it('a new phone gets everything back', async ({phone}) => {
  const a = await (await phone()).open();
  await filled(a);
  const f = await a.backup();
  const app = await (await phone()).open();
  await app.give('#old', f);
  await app.see('#told', /^That backup was made on another phone\. Whose is it\?/);
  await app.give('#old', tempFile('notes.txt', 'not a backup'));
  await app.see(
    '#told',
    /isn't a backup this app can read/,
    'another file, so the question is over',
  );
  await app.give('#old', f);
  await app.see('#told', /^That backup was made on another phone\. Whose is it\?/);
  await app.count(0);
  await app.tap('#ismine');
  await app.see('#told', '2 visits added.');
  await app.count(2);
  assert.deepEqual(await app.stored('visits'), await a.stored('visits'));
  assert.deepEqual(
    (await app.stored('photos')).map(p => [p.id, p.size]),
    (await a.stored('photos')).map(p => [p.id, p.size]),
  );
  await app.county('39097');
  await until(() => app.pictures('#pics'), 2);
  await app.tap('#x');
  assert.equal(open(await app.backup()).owner, open(f).owner, 'it carries on as the same person');
});
it('restoring only adds what is missing', async ({phone}) => {
  const app = await (await phone()).open();
  await filled(app);
  const f = await app.backup();
  await app.county('39097');
  await app.tap('#drop');
  await app.yes();
  await app.count(1);
  await app.tap('#x');
  await app.give('#old', f);
  await app.see('#told', '1 visit added, 1 visit already here.');
  await app.count(2);
  assert.equal((await app.stored('photos')).length, 2);
  const all = await app.stored('visits');
  await app.give('#old', f);
  await app.see('#told', '2 visits already here.');
  assert.deepEqual(await app.stored('visits'), all);
});
it('files from the Claude version work, and the newer copy of a visit wins', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097', 'Mine');
  await app.county('39097');
  await app.addPhotos('pic1.jpg');
  await app.tap('#x');
  await app.give(
    '#old',
    tempFile('claude.json', {
      format: 1,
      visits: [
        {fips: '39097', visitedOn: '2020-01-01', notes: 'older', photoIds: []},
        {fips: '39011', visitedOn: '2026-02-14', notes: '', photoIds: ['photo-0001']},
        {fips: '99999', visitedOn: '2026-01-01'},
        {fips: '39001', visitedOn: '2199-01-01'},
        {fips: '39035', visitedOn: null, secondBuilding: {seenOn: '2025-06-01'}},
      ],
    }),
  );
  await app.see(
    '#told',
    "1 visit added, 1 visit already here. 1 photo wasn’t in the file, so add it again. 1 visit is to a place this version doesn't have, so it was left out. Update the app and use the file again.",
  );
  assert.equal((await app.visit('39097')).notes, 'Mine');
  assert.deepEqual(
    (await app.stored('visits')).map(v => v.id),
    ['39011', '39035-2', '39097'],
  );
  await app.give(
    '#old',
    tempFile('newer.json', {
      visits: [
        {
          fips: '39097',
          visitedOn: '2026-01-05',
          notes: 'newer',
          updatedAt: '2199-01-01T00:00:00.000Z',
          photos: [],
        },
      ],
    }),
  );
  await app.see('#told', '1 visit updated.');
  assert.equal((await app.visit('39097')).notes, 'newer');
  assert.deepEqual(await app.stored('photos'), []);
});
it('a file that is not a backup changes nothing', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  const all = await app.stored('visits');
  await app.give('#old', fixture('pic2.jpg'));
  await app.see('#told', "“pic2.jpg” isn't a backup this app can read. Nothing was changed.");
  assert.deepEqual(await app.stored('visits'), all);
});
it('when the phone is full, nothing is half restored', async ({phone}) => {
  const app = await (await phone()).open();
  await app.page.evaluate(() => {
    let n = 0;
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (x) {
      if (this.name === 'visits' && ++n === 2) {
        this.transaction.abort();
        throw new DOMException('full', 'QuotaExceededError');
      }
      return real.call(this, x);
    };
  });
  await app.give(
    '#old',
    tempFile('two.json', {
      visits: [
        {fips: '39001', visitedOn: '2026-01-05'},
        {fips: '39003', visitedOn: '2026-01-05'},
      ],
    }),
  );
  await app.see('#told', 'The phone is out of storage, so nothing was restored.');
  await app.count(0);
  assert.deepEqual(await app.stored('visits'), []);
});
it('a file from a newer version of the app changes nothing, and says what to do', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049', 'Mine');
  const all = await app.stored('visits');
  const newer = tempFile('newer.json', {
    format: FORMAT + 1,
    visits: [{fips: '39001', visitedOn: '2026-01-02'}],
  });
  await app.give('#old', newer);
  await app.see(
    '#told',
    /newer\.json” was made by a newer version of this app\. Close the app and open it again to update it.*Nothing was changed\.$/,
  );
  await app.give('#pal', newer);
  await app.see('#met', /was made by a newer version of this app/);
  assert.equal(await app.$('#palform').isVisible(), false);
  assert.deepEqual(await app.stored('visits'), all);
  assert.deepEqual(await app.stored('friends'), []);
  await app.count(1);
});
const losePhoto = (app, id) =>
  app.page.evaluate(
    id =>
      new Promise(ok => {
        const r = indexedDB.open('courthouses');
        r.onsuccess = () => {
          const t = r.result.transaction('photos', 'readwrite');
          t.objectStore('photos').delete(id);
          t.oncomplete = () => {
            r.result.close();
            ok();
          };
        };
      }),
    id,
  );
it('a photo one phone has lost stays on the other, and comes back from its backup', async ({
  phone,
}) => {
  const first = await phone();
  let one = await first.open();
  await filled(one);
  const two = await (await phone()).open();
  await two.give('#old', await one.backup('start.zip'));
  await two.tap('#ismine');
  await two.see('#told', '2 visits added.');
  const ids = (await one.visit('39097')).photoIds;
  await losePhoto(one, ids[0]);
  await one.close();
  one = await first.open(); // it reads the photo again
  await one.county('39097');
  await until(() => one.$('#pics button').filter({hasText: 'Photo not available'}).count(), 1);
  await one.$('#notes').fill('Changed after the photo was lost');
  await one.$('#notes').blur();
  await until(async () => (await one.visit('39097')).notes, /^Changed/);
  await one.tap('#x');
  await two.give('#old', await one.backup('without.zip'));
  await two.see('#told', '1 visit updated, 1 visit already here.');
  assert.match((await two.visit('39097')).notes, /^Changed/);
  assert.deepEqual((await two.visit('39097')).photoIds, ids);
  await two.county('39097');
  await until(() => two.pictures('#pics'), 2, 'both photos are still here');
  await two.tap('#x');
  const whole = await two.backup('whole.zip');
  await one.county('39097');
  await until(() => one.pictures('#pics'), 1);
  await one.give('#old', whole);
  await one.see('#told', '2 visits already here. 1 lost photo is back.');
  await one.see('#kept', /1 visit has changed since\.$/, 'the last backup does not have it');
  await one.$('#menuoff').tap();
  await until(() => one.pictures('#pics'), 2, 'the card that was open shows it');
});
it('a backup says so when the phone has lost a photo, and stops when it is dealt with', async ({
  phone,
}) => {
  const height = 568; // the smallest phone, where the answer would end below the screen
  const p = await phone({viewport: {width: 320, height}});
  let app = await p.open();
  await filled(app);
  const lose = (await app.visit('39097')).photoIds[0];
  await losePhoto(app, lose);
  await app.close();
  app = await p.open();
  const {data, zip} = open(await app.backup());
  assert.deepEqual(
    data.visits.find(v => v.place === '39097').photos.map(p => !!p.file),
    [false, true],
  );
  assert.equal(zip.size, 2);
  await app.see(
    '#told',
    told(
      "Backup made. 1 photo isn't in it, because this phone no longer has it. Look for “Photo not available” in Madison County.",
      'backup',
      'zip',
    ),
  );
  await app.see('#kept', /Nothing has changed since\.$/, 'it is a backup all the same');
  const end = async () => {
    const {y, height} = await app.$('#told').boundingBox();
    return y + height;
  };
  await until(end, y => y < height + 1, 'all of it is in view');
  await app.county('39097');
  await app.$('#pics button').filter({hasText: 'Photo not available'}).tap();
  await app.$('#bin').tap();
  await app.yes();
  await until(async () => (await app.visit('39097')).photoIds.includes(lose), false);
  await app.tap('#x');
  await app.backup();
  await app.see('#told', told('Backup made.', 'backup', 'zip'));
});
