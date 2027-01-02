// Miles driven: typed in for a day in your numbers, or taken from a finished trip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {day, it, loseSignal, tempFile} from './phone.js';
const trips = JSON.parse(fs.readFileSync(new URL('../../app/public/trips.json', import.meta.url)));
const central = trips.find(t => t.name === 'Central Ohio');
const miles = async app =>
  (await app.stored('settings'))
    .filter(s => s.id.startsWith('m-'))
    .map(s => [s.value.day, s.value.miles]);
const open = app => app.tap('#count button');
const shut = app => app.$('#numbersoff').tap();
async function type(app, on, n) {
  await app.$('#driveday').fill(on);
  await app.$('#drivemiles').fill(n);
  await app.tap('#drivesave');
}
const visits = places => tempFile('visits.json', {visits: places});

it('the miles of a day are typed in, changed and removed, and work without a signal', async ({
  phone,
}) => {
  const p = await phone();
  let app = await p.open();
  await open(app);
  assert.equal(await app.$('#driveday').inputValue(), day, 'today, until another day is picked');
  await type(app, '2026-10-12', '212.5');
  await app.see('#drivesaid', 'Saved: 212.5 miles on Oct 12, 2026.');
  await type(app, '2026-10-13', '40');
  await app.see('#tiles', /^Miles driven\s+253\s+on 2 days$/);
  await app.see('#drivedays', /^Oct 13, 2026\s+40 miles\s+Oct 12, 2026\s+212\.5 miles$/);
  await app.tap('#drivedays li >> nth=1 >> button');
  assert.equal(await app.$('#drivemiles').inputValue(), '212.5');
  await app.$('#drivemiles').fill('215');
  await app.tap('#drivesave');
  await app.see('#drivesaid', 'Saved: 215 miles on Oct 12, 2026.');
  await app.tap('#drivedays li >> nth=0 >> button');
  await app.tap('#driveoff');
  await app.see('#ask', /^Remove these miles\?\s+40 miles, Oct 13, 2026/);
  await app.yes();
  await app.see('#drivesaid', 'Removed the miles of Oct 13, 2026.');
  assert.deepEqual(await miles(app), [['2026-10-12', 215]]);
  await shut(app);
  await app.close();
  loseSignal();
  app = await p.open();
  await open(app);
  await app.see('#drivedays', /^Oct 12, 2026\s+215 miles$/);
});
it('what makes no sense is not saved, and it says why', async ({phone}) => {
  const app = await (await phone()).open();
  await open(app);
  for (const odd of ['', '0', 'far', '2001'])
    await type(app, '2026-10-12', odd).then(() =>
      app.see('#drivesaid', 'Type the miles of that day, between 0.1 and 2,000.'),
    );
  await app.$('#driveday').fill('');
  await app.$('#drivemiles').fill('5');
  await app.tap('#drivesave');
  await app.see('#drivesaid', "Pick a day that isn't in the future.");
  assert.deepEqual(await miles(app), []);
});
it('what you type for the next day stays while the last one is being saved', async ({phone}) => {
  const app = await (await phone()).open();
  await open(app);
  await app.$('#driveday').fill('2026-10-12');
  await app.$('#drivemiles').fill('212');
  // the phone is slow to save it
  await app.page.evaluate(() => {
    const waiting = new Promise(ok => (self.letGo = ok));
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...a) {
      const t = real.apply(this, a);
      const set = f => t.addEventListener('complete', e => waiting.then(() => f(e)));
      Object.defineProperty(t, 'oncomplete', {set});
      return t;
    };
  });
  await app.tap('#drivesave');
  await app.$('#driveday').fill('2026-10-13');
  await app.$('#drivemiles').fill('40');
  await app.page.evaluate(() => self.letGo());
  await app.see('#drivedays', /^Oct 12, 2026\s+212 miles$/);
  assert.equal(await app.$('#driveday').inputValue(), '2026-10-13');
  assert.equal(await app.$('#drivemiles').inputValue(), '40');
  await app.tap('#drivesave');
  await app.see('#drivesaid', 'Saved: 40 miles on Oct 13, 2026.');
});
it('a day says what you visited, and a long list starts with five days', async ({phone}) => {
  const app = await (await phone()).open();
  await app.give(
    '#old',
    visits([
      {fips: '39001', visitedOn: '2026-10-12'},
      {fips: '39003', visitedOn: '2026-10-12'},
    ]),
  );
  await app.see('#told', '2 visits added.');
  await app.tap('#menuoff');
  await open(app);
  await app.$('#driveday').fill('2026-10-12');
  await app.see('#drivesaid', 'You visited Adams and Allen that day.');
  for (let i = 1; i <= 6; i++) await type(app, `2026-10-0${i}`, String(i * 10));
  await app.see('#drivesaid', 'Saved: 60 miles on Oct 6, 2026.');
  assert.equal(await app.$('#drivedays li').count(), 5);
  await app.tap('#drivesall');
  assert.equal(await app.$('#drivedays li').count(), 6);
});
it('a trip you have finished offers its miles for the day of its last stop', async ({phone}) => {
  const app = await (await phone()).open();
  const stops = central.stops.map(([fips], i) => ({
    fips,
    visitedOn: i ? '2026-10-11' : '2026-10-12',
  }));
  await app.give('#old', visits(stops.slice(1)));
  await app.see('#told', /added\.$/);
  await app.tap('#menuoff');
  await app.trip('Central Ohio');
  assert.equal(await app.$('#tripmiles').count(), 0, 'one stop is left');
  await app.give('#old', visits(stops));
  await app.see('#told', /added/);
  await app.tap('#menuoff');
  await app.trip('Central Ohio');
  await app.see('#tripmiles', /^Did you drive it as planned\?\s+Add 347 miles to Oct 12, 2026$/);
  await app.page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    self.room = () => (IDBObjectStore.prototype.put = put);
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await app.tap('#addmiles');
  await app.see('#tripsaid', "That didn't save: the phone is out of storage.");
  assert.deepEqual(await miles(app), []);
  await app.page.evaluate(() => self.room());
  await app.tap('#addmiles');
  await app.see('#tripsaid', 'Saved: 347 miles on Oct 12, 2026.');
  await app.see('#tripmiles', 'Your numbers have 347 miles on Oct 12, 2026.');
  assert.deepEqual(await miles(app), [['2026-10-12', 347]]);
});
it('a backup brings them to a new phone, also with no visits, and the menu says what it lacks', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await open(app);
  await type(app, '2026-10-12', '212');
  await app.see('#drivesaid', /^Saved/);
  await shut(app);
  await app.tap('#menuon');
  await app.see('#kept', 'No backup yet.');
  const file = await app.backup();
  await app.see('#kept', /Nothing has changed since\.$/);
  await app.tap('#menuoff');
  await open(app);
  await type(app, '2026-10-13', '40');
  await app.see('#drivesaid', /^Saved/);
  await shut(app);
  await app.tap('#menuon');
  await app.see('#kept', /The miles of 1 day aren't in it yet\.$/);
  const next = await (await phone()).open();
  await next.give('#old', file);
  await next.tap('#ismine');
  await next.see('#told', 'Miles of 1 day added.');
  await next.tap('#menuoff');
  await open(next);
  await next.see('#tiles', /^Miles driven\s+212\s+on 1 day$/);
});
it('a full phone says so and keeps what it had', async ({phone}) => {
  const app = await (await phone()).open();
  await open(app);
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await type(app, '2026-10-12', '212');
  await app.see('#drivesaid', "That didn't save: the phone is out of storage.");
  assert.equal(await app.$('#drivedays').count(), 0);
  assert.equal(await app.$('#drivemiles').inputValue(), '212', 'it can be tried again');
});
