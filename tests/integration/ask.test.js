// The box that asks before anything is deleted.
import assert from 'node:assert/strict';
import {it, pause, tempFile, until} from './phone.js';
const open = app => app.$('#ask').isVisible();
const closed = app => until(() => app.$('#ask').count(), 0, 'the box closes');
const focus = app => app.page.evaluate(() => document.activeElement.id);
// Safari gives a tapped button no focus, but the card around it has it
const inCard = app => app.page.evaluate(() => !!document.activeElement.closest('#card'));
const sam = () =>
  tempFile('sam.json', {
    visits: [
      {fips: '39001', visitedOn: '2026-01-05'},
      {fips: '39003', visitedOn: '2026-01-06'},
    ],
  });

it('removing a visit asks in a box that blocks everything else, and says what will go', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39097', 'Clock tower');
  await app.county('39097');
  await app.addPhotos('pic1.jpg');
  await app.tap('#drop');
  await until(() => open(app), true);
  assert.match(
    await app.text('#ask'),
    /^Remove this visit\?\s+Madison County, .+\s+Its note and photo will be deleted from this app\. This can't be undone\.\s+Remove visit\s+Keep visit$/,
  );
  const box = await app.$('#ask').boundingBox();
  const {width, height} = app.page.viewportSize();
  assert.ok(
    Math.abs(box.x + box.width / 2 - width / 2) < 1 &&
      Math.abs(box.y + box.height / 2 - height / 2) < 1,
    'in the middle',
  );
  assert.ok(box.width <= width - 32 && box.y > 40);
  const behind = s =>
    app.page.evaluate(s => {
      const b = document.querySelector(s).getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return !!hit?.closest('#screen');
    }, s);
  for (const s of ['#x', '#drop', '#menuon'])
    assert.equal(await behind(s), false, `${s} can't be reached`);
  assert.notEqual(
    await app.$('#ask').evaluate(e => getComputedStyle(e, '::backdrop').backgroundColor),
    'rgba(0, 0, 0, 0)',
    'the rest is dimmed',
  );
  assert.deepEqual(
    await app
      .$('#ask')
      .evaluate(e =>
        [e.getAttribute('aria-labelledby'), e.getAttribute('aria-describedby')].map(
          i => !!document.getElementById(i)?.textContent,
        ),
      ),
    [true, true],
  );
  assert.equal(await focus(app), 'ask', 'neither answer is ready to be pressed by accident');
  await app.count(1);
  await app.yes();
  await app.count(0);
  assert.deepEqual(await app.stored('photos'), []);
});
it('Keep, Escape, and a tap outside the box all leave the visit alone', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  for (const leave of [
    () => app.no(),
    () => app.page.keyboard.press('Escape'),
    () => app.page.touchscreen.tap(12, 60),
  ]) {
    await app.tap('#drop');
    await until(() => open(app), true);
    await leave();
    await closed(app);
    assert.equal(await app.$('#card').isVisible(), true, 'the card stays open');
    assert.equal(await inCard(app), true, 'and has the focus again');
    await app.see('#say', 'Saved.');
  }
  await app.count(1);
  assert.ok(await app.visit('39097'));
});
it('a tap inside the box, beside the buttons, is not an answer', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  await app.tap('#drop');
  await until(() => open(app), true);
  await app.$('#ask h2').tap();
  await pause(60);
  const b = await app.$('#ask').boundingBox();
  await app.page.touchscreen.tap(b.x + 5, b.y + 5);
  await pause(60);
  assert.equal(await open(app), true);
  await app.no();
  await app.count(1);
});
it('a double tap on Remove does not answer the question by itself', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  await app.page.evaluate(() => {
    document.querySelector('#drop').click();
  });
  await app.page.evaluate(() => document.querySelector('#yes').click());
  await pause(60);
  assert.equal(await open(app), true);
  await app.count(1);
  await app.yes();
  await app.count(0);
});
it('a note still being typed is named in the question', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  await app.$('#notes').fill('New');
  await app.page.evaluate(() => document.querySelector('#drop').click());
  await app.see('#ask', /Its note will go too\. You can undo this right after\./);
  await app.yes();
  await app.tap('#back');
  await until(async () => (await app.visit('39097'))?.notes, 'New');
});
it('removing a friend asks in the same box, over the menu', async ({phone}) => {
  const app = await (await phone()).open();
  await app.merge(sam(), 'Sam');
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.see(
    '#ask',
    /^Remove Sam\?\s+2 visits, merged today at .+\s+Sam's visits, notes and photos will be deleted from this app\. Yours won't change\. To get them back, merge their file again\.\s+Remove friend\s+Keep friend$/,
  );
  await app.no();
  assert.equal(await app.$('#menubox').isVisible(), true, 'the menu stays open');
  assert.equal((await app.stored('friends')).length, 1);
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.yes();
  await app.see('#met', /^Removed Sam/);
  assert.equal((await app.stored('friends')).length, 0);
  assert.equal(await app.$('#menubox').isVisible(), true);
});
it('the box fits a small phone with a long name, in dark mode too', async ({phone}) => {
  for (const colorScheme of ['light', 'dark']) {
    const app = await (await phone({viewport: {width: 320, height: 480}, colorScheme})).open();
    await app.merge(sam(), 'Wolfeschlegelsteinhausenbergerdorff Senior'.slice(0, 40));
    await app.tap('#pallist button[aria-label^="Remove"]');
    await until(() => open(app), true);
    const b = await app.$('#ask').boundingBox();
    assert.ok(
      b.x >= 8 && b.x + b.width <= 312 && b.y >= 0 && b.y + b.height <= 480,
      JSON.stringify(b),
    );
    assert.ok(
      await app.$('#ask').evaluate(e => e.scrollWidth <= e.clientWidth),
      'nothing sticks out',
    );
    await app.no();
  }
});
it('the page behind the box stays still', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.county('39097');
  const at = () => app.page.evaluate(() => scrollY);
  const was = await at();
  await app.tap('#drop');
  await until(() => open(app), true);
  assert.equal(
    await app.page.evaluate(() => getComputedStyle(document.documentElement).overflowY),
    'hidden',
  );
  assert.equal(await at(), was);
  await app.no();
  assert.equal(await at(), was);
});
