import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixture, it, until} from './phone.js';

it('photos are shrunk, lose their location, and stay with the visit', async ({phone}) => {
  assert.ok(
    fs.readFileSync(fixture('pic1.jpg')).includes('Exif'),
    'the test picture has location data to lose',
  );
  const p = await phone();
  let app = await p.open();
  await app.mark('39097', 'Clock tower');
  await app.county('39097');
  await app.addPhotos('pic1.jpg', 'pic2.jpg', 'not-a-picture.jpg');
  await app.see('#oops', /couldn't be read/);
  const v = await app.visit('39097');
  const pics = await app.stored('photos');
  assert.equal(v.notes, 'Clock tower');
  assert.deepEqual(v.photoIds.slice().sort(), pics.map(x => x.id).sort());
  for (const x of pics) assert.deepEqual([x.start, x.exif], [[255, 216], false]);
  await until(() => app.pictures('#pics'), 2);
  await app.close();
  app = await p.open();
  assert.match(await app.line('39097'), /notes · 2 photos/);
  await app.county('39097');
  await until(() => app.pictures('#pics'), 2);
  await app.tap('#pics button >> nth=0');
  await until(
    () =>
      app.page.evaluate(() => {
        const i = document.getElementById('bigimg');
        return Math.max(i.naturalWidth, i.naturalHeight);
      }),
    1600,
    'long side of the picture',
  );
  await app.tap('#shut');
  assert.equal(await app.$('#big').isVisible(), false);
});
it('several pictures that cannot be read are counted, and the others are kept', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  await app.addPhotos('not-a-picture.jpg', 'pic1.jpg', 'not-a-picture.jpg');
  await app.see('#oops', "2 photos couldn't be read. Try saving them as JPEGs first.");
  await until(() => app.pictures('#pics'), 1);
  assert.doesNotMatch(await app.text('#pics'), /Saving|not available/);
  assert.equal((await app.visit('39097')).photoIds.length, 1);
  await app.addPhotos('pic2.jpg');
  await until(() => app.$('#oops').isVisible(), false, 'it is over once the next ones are fine');
});
it('a photo shows as soon as it is added, one at a time or several', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.county('39049');
  await app.addPhotos('pic1.jpg');
  await until(() => app.pictures('#pics'), 1, 'one photo shows');
  await app.addPhotos('pic2.jpg', 'pic1.jpg');
  await until(() => app.pictures('#pics'), 3, 'three photos show');
  assert.doesNotMatch(await app.text('#pics'), /not available/);
  await app.tap('#x');
  await app.county('39049');
  await until(() => app.pictures('#pics'), 3, 'and again when the card is reopened');
});
it('deleting a photo asks first', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  await app.addPhotos('pic1.jpg', 'pic2.jpg');
  await app.tap('#pics button >> nth=0');
  await app.tap('#bin');
  await app.see('#ask h2', 'Delete this photo?');
  await app.see('#ask', /Photo 1 of 2, Madison County/);
  await app.no();
  assert.equal(await app.$('#big').isVisible(), true, 'back to the photo');
  assert.equal((await app.stored('photos')).length, 2);
  await app.tap('#bin');
  await app.yes();
  await until(async () => (await app.stored('photos')).length, 1);
  assert.equal((await app.visit('39097')).photoIds.length, 1);
});
it('removing a visit with photos asks first, then deletes them too', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  await app.addPhotos('pic1.jpg');
  await app.tap('#drop');
  await app.see('#ask', /Its photo will be deleted from this app\. This can't be undone\./);
  await app.no();
  await app.count(1);
  assert.equal((await app.stored('photos')).length, 1);
  await app.tap('#drop');
  await app.yes();
  await app.count(0);
  assert.equal(await app.text('#say'), '', 'photos are gone for good, so there is no Undo');
  await until(async () => [await app.visit('39097'), await app.stored('photos')], [undefined, []]);
});
