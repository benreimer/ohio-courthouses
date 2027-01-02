// A backup from one version opens in the next. The samples are one file for every kind of backup
// there has ever been, and live/ has the version people use now ("npm run live" puts it there).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {it, site, tempFile, until} from './phone.js';
import {asSaved, bytesOf, SAMPLES, wanted} from '../backups/samples.js';

const LIVE = fileURLToPath(new URL('../../live/', import.meta.url));
const NEWEST = SAMPLES.findLast(s => s.file.includes('normal'));
// for the live version, which may not know the newest format yet
const [NORMAL, LOST] = ['2-normal.zip', '2-lost-photo.zip'].map(f =>
  SAMPLES.find(s => s.file === f),
);
const fileOf = sample => tempFile(sample.file, bytesOf(sample));
const counted = visits => visits.filter(v => !v.id.endsWith('-2')).length;
const isSite = id => id.startsWith('oh-');
const courthouses = visits => visits.filter(v => !isSite(v.id));
// the miles of each day
const drivesOf = async app =>
  (await app.stored('settings')).filter(s => s.id.startsWith('m-')).map(s => s.value);

async function restore(app, file) {
  await app.give('#old', file);
  const said = await until(
    () => app.text('#told'),
    t => t && !/…$/.test(t),
    'an answer',
  );
  if (/Whose is it\?/.test(said)) await app.tap('#ismine');
  return until(
    () => app.text('#told'),
    t => /\.$/.test(t) && !/Whose/.test(t),
    'the visits restored',
  );
}
// everything the phone keeps of the visits
const kept = async app => ({
  visits: await app.stored('visits'),
  photos: await app.stored('photos'),
});

// the saved trips, apart from when each last changed on this phone
const tripsOf = async app =>
  (await app.stored('settings'))
    .filter(s => s.id.startsWith('t-'))
    .map(({value: {updatedAt, ...trip}}) => trip);

for (const sample of SAMPLES)
  it(`a backup from ${sample.madeBy} (${sample.file}) comes back in full on a new phone`, async ({
    phone,
  }) => {
    const want = wanted(sample);
    const app = await (await phone()).open();
    const said = await restore(app, fileOf(sample));
    assert.match(said, new RegExp(`^${counted(want.visits)} visits added\\.`));
    if (want.trips.length)
      assert.match(said, new RegExp(` ${want.trips.length} saved trips added\\.`));
    else assert.doesNotMatch(said, /trip/);
    if (sample.missing) assert.match(said, new RegExp(`${sample.missing} photos weren’t in the`));
    else assert.doesNotMatch(said, /photo/);
    if (want.drives.length) assert.match(said, / Miles of 2 days added\./);
    else assert.doesNotMatch(said, /Miles/);
    await app.count(counted(courthouses(want.visits)));
    const got = await kept(app);
    assert.deepEqual(asSaved(got.visits, want), want.visits);
    assert.deepEqual(got.photos.map(p => p.id).sort(), Object.keys(want.photos).sort());
    for (const p of got.photos) assert.deepEqual(p.start, [0xff, 0xd8]);
    assert.deepEqual(await tripsOf(app), want.trips);
    assert.deepEqual(await drivesOf(app), want.drives);
    if (!want.trips.length) return;
    // and each one opens
    for (const {name, stops} of want.trips) {
      if (stops.some(([id]) => isSite(id))) {
        await app.$('#tripoff').tap();
        await app.tap('#lists');
        await app.choose('presidential');
        await app.count(counted(want.visits) - counted(courthouses(want.visits)));
      }
      await app.tap('#plan');
      await app.$('#mytrips li > button').filter({hasText: name}).tap();
      await app.see('#trip h2', name);
      assert.equal((await app.stops()).length, stops.length);
    }
  });

/* ---------- the version people have now ---------- */
// Runs something in the live version. Its buttons have the names they had then, so if one is
// renamed, this needs the old name until the new version is live.
async function inLive(phone, doing) {
  assert.ok(fs.existsSync(LIVE + 'index.html'), 'run "npm run live" first');
  site.from = LIVE;
  const p = await phone({serviceWorkers: 'block'}); // so the next version isn't held back
  const app = await p.open();
  const result = await doing(app);
  await app.close();
  site.from = null;
  return {p, result};
}
it('a backup from the live version comes back in full in this one, for you and for a friend', async ({
  phone,
}) => {
  const {result} = await inLive(phone, async app => {
    await restore(app, fileOf(NORMAL));
    await app.county('39175');
    await app.$('#notes').fill('Added in the live version');
    await app.$('#notes').blur();
    await until(
      async () => (await app.visit('39175')).notes,
      'Added in the live version',
      'the note saved',
    );
    await app.addPhotos('pic1.jpg');
    await app.tap('#x');
    return {file: await app.backup(), had: await kept(app)};
  });
  const {file, had} = result;
  const app = await (await phone()).open();
  await restore(app, file);
  const got = await kept(app);
  assert.deepEqual({...got, visits: asSaved(got.visits, had)}, had);
  const friend = await (await phone()).open();
  assert.match(await friend.merge(file, 'Sam'), /^Merged Sam's file: 87 visits\./);
  assert.equal((await friend.stored('photos')).length, had.photos.length);
});
it('a backup from this version comes back in full in the live one, or is refused with a reason', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await restore(app, fileOf(NEWEST));
  await app.county('39049');
  await app.addPhotos('pic2.jpg');
  await app.tap('#x');
  const file = await app.backup();
  const had = await kept(app);
  await app.close();
  await inLive(phone, async live => {
    const said = await restore(live, file);
    // a new format on purpose: friends have to update before they can open it
    if (/was made by a newer version/.test(said)) {
      assert.match(said, /Close the app and open it again to update it.* Nothing was changed\.$/);
      await live.give('#pal', file);
      await live.see('#met', /was made by a newer version/);
      for (const store of ['visits', 'photos', 'friends'])
        assert.deepEqual(await live.stored(store), []);
      return assert.deepEqual(await tripsOf(live), []);
    }
    // anything the live version doesn't keep means this needs a new format
    assert.deepEqual(await kept(live), had);
  });
});
it('everything the live version has saved is still there after the update', async ({phone}) => {
  const everything = async app =>
    Object.fromEntries(
      await Promise.all(
        ['visits', 'photos', 'friends', 'settings'].map(async s => [s, await app.stored(s)]),
      ),
    );
  const {p, result: before} = await inLive(phone, async app => {
    await restore(app, fileOf(NORMAL));
    await app.merge(fileOf(LOST), 'Sam');
    await app.tap('#pallist button[aria-label="Edit Sam"]');
    await app.$('.colors input[value=pink]').tap();
    await app.tap('#palok');
    await until(() => app.$('#palform').count(), 0);
    await app.merge(
      // a format that much older versions can read as well, to try the update from one of those
      tempFile('pat.json', {format: 2, visits: [{fips: '39175', visitedOn: '2026-01-05'}]}),
      'Pat',
    );
    await app.$('#app2').selectOption('waze');
    await app.tap('#menuoff');
    await app.$('#whose').selectOption({label: 'Sam'});
    await until(
      async () => (await app.stored('settings')).find(s => s.id === 'showFriend')?.value,
      Boolean,
    );
    await app.trip('Central Ohio');
    await app.tap('#keep');
    await app.$('#ownname').fill('Spring break');
    await app.tap('#ownok');
    await app.see('#trip h2', 'Spring break');
    return everything(app);
  });
  const app = await p.open();
  await app.see('#trip h2', 'Spring break');
  const after = await everything(app);
  // which list was chosen is new in 1.14.0, so a version before it has nothing to compare
  if (!before.settings.some(s => s.id === 'list'))
    after.settings = after.settings.filter(s => s.id !== 'list');
  assert.deepEqual(after, before);
  await app.tap('#tripoff');
  await app.count(87);
  await app.see('#whose option:checked', 'Sam');
  await app.see('#key', /Only Sam \d+$/);
  await app.tap('#menuon');
  assert.deepEqual(
    await app.page.evaluate(() =>
      [...document.querySelectorAll('#pallist b')].map(b => [
        b.textContent,
        b.querySelector('i').className,
      ]),
    ),
    [
      ['Pat', 'gold'],
      ['Sam', 'pink'],
    ],
    'the color each of them had',
  );
  assert.equal(await app.$('#app2').inputValue(), 'waze');
  // and the first backup after it has the trip that was saved before
  await app.see('#kept', 'No backup yet.');
  const file = await app.backup();
  await app.see('#kept', /Nothing has changed since\.$/);
  const next = await (await phone()).open();
  assert.match(await restore(next, file), /^87 visits added\. 1 saved trip added\./);
  assert.deepEqual(await tripsOf(next), await tripsOf(app));
});
