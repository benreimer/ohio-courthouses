// A backup from one version opens in the next. The samples are one file for every kind of backup
// there has ever been, and live/ has the version people use now ("npm run live" puts it there).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {it, site, tempFile, until} from './phone.js';
import {bytesOf, SAMPLES, wanted} from '../backups/samples.js';

const LIVE = fileURLToPath(new URL('../../live/', import.meta.url));
const NORMAL = SAMPLES.findLast(s => s.file.includes('normal'));
const fileOf = sample => tempFile(sample.file, bytesOf(sample));
const counted = visits => visits.filter(v => !v.id.endsWith('-2')).length;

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

for (const sample of SAMPLES)
  it(`a backup from ${sample.madeBy} (${sample.file}) comes back in full on a new phone`, async ({
    phone,
  }) => {
    const want = wanted(sample);
    const app = await (await phone()).open();
    const said = await restore(app, fileOf(sample));
    assert.match(said, new RegExp(`^${counted(want.visits)} visits added\\.`));
    if (sample.missing) assert.match(said, new RegExp(`${sample.missing} photos weren’t in the`));
    else assert.doesNotMatch(said, /photo/);
    await app.count(counted(want.visits));
    const got = await kept(app);
    assert.deepEqual(got.visits, want.visits);
    assert.deepEqual(got.photos.map(p => p.id).sort(), Object.keys(want.photos).sort());
    for (const p of got.photos) assert.deepEqual(p.start, [0xff, 0xd8]);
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
  assert.deepEqual(await kept(app), had);
  const friend = await (await phone()).open();
  assert.match(await friend.merge(file, 'Sam'), /^Merged Sam's file: 87 visits\./);
  assert.equal((await friend.stored('photos')).length, had.photos.length);
});
it('a backup from this version comes back in full in the live one, or is refused with a reason', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await restore(app, fileOf(NORMAL));
  await app.county('39049');
  await app.addPhotos('pic2.jpg');
  await app.tap('#x');
  const file = await app.backup();
  const had = await kept(app);
  await app.close();
  await inLive(phone, async live => {
    const said = await restore(live, file);
    // a new format on purpose: friends have to update before they can open it
    if (/was made by a newer version/.test(said))
      return assert.deepEqual(await live.stored('visits'), []);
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
    await app.merge(fileOf(SAMPLES.find(s => s.file.includes('lost'))), 'Sam');
    await app.$('#app2').selectOption('waze');
    await app.trip('Central Ohio');
    await app.tap('#keep');
    await app.$('#ownname').fill('Spring break');
    await app.tap('#ownok');
    await app.see('#trip h2', 'Spring break');
    return everything(app);
  });
  const app = await p.open();
  await app.count(87);
  await app.see('#trip h2', 'Spring break');
  await app.tap('#menuon');
  await app.see('#pallist', /^Sam\n/);
  assert.equal(await app.$('#app2').inputValue(), 'waze');
  assert.deepEqual(await everything(app), before);
});
