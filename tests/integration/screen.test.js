import assert from 'node:assert/strict';
import {ANDROID, day, engine, it, until} from './phone.js';

it('search finds counties and county seats', async ({phone}) => {
  const app = await (await phone()).open();
  await app.$('#q').fill('columbus');
  assert.deepEqual(await app.rows(), ['Franklin']);
  await app.$('#q').fill('van');
  assert.deepEqual(await app.rows(), ['Van Wert']);
  await app.$('#q').fill('zzz');
  await app.see('#none', 'No county or county seat matches “zzz”.');
  await app.$('#q').fill('');
  assert.equal((await app.rows()).length, 88);
});
it('visited and not visited filters', async ({phone}) => {
  const app = await (await phone()).open();
  await app.tap('#t-done');
  await app.see('#none', /^No visits yet/);
  await app.tap('#t-all');
  await app.mark('39049');
  await app.mark('39097');
  await app.tap('#t-done');
  assert.deepEqual(await app.rows(), ['Franklin', 'Madison']);
  await app.tap('#t-todo');
  assert.equal((await app.rows()).length, 86);
});
const scale = app =>
  app.page.evaluate(
    () =>
      +document
        .querySelector('#map > g')
        .getAttribute('transform')
        .match(/scale\(([\d.]+)/)[1],
  );
it('zoom buttons', async ({phone}) => {
  const app = await (await phone()).open();
  assert.equal(await app.$('#zout').isDisabled(), true);
  await app.tap('#zin');
  assert.ok(Math.abs((await scale(app)) - 1.8) < 0.01);
  for (let i = 0; i < 3; i++) await app.tap('#zin');
  assert.equal(await scale(app), 8);
  assert.equal(await app.$('#zin').isDisabled(), true);
  for (let i = 0; i < 4; i++) await app.tap('#zout');
  assert.equal(await scale(app), 1);
});
it(
  'pinching zooms the map',
  {skip: engine !== 'chromium' && 'only Chrome can fake two fingers'},
  async ({phone}) => {
    const p = await phone();
    const app = await p.open();
    const c = await p.newCDPSession(app.page);
    const touch = (type, xs) =>
      c.send('Input.dispatchTouchEvent', {type, touchPoints: xs.map((x, id) => ({x, y: 330, id}))});
    await touch('touchStart', [180]);
    await touch('touchStart', [180, 210]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [180 - i * 8, 210 + i * 8]);
    await touch('touchEnd', []);
    await until(
      () => scale(app),
      s => s > 3,
      'zoom',
    );
    assert.equal(await app.$('#card').isVisible(), false, 'a pinch is not a tap');
  },
);
it('dragging the map with a mouse moves it, and does not open a county', async ({phone}) => {
  const app = await (
    await phone({viewport: {width: 1280, height: 800}, isMobile: false, hasTouch: false}, null)
  ).open();
  const {mouse} = app.page;
  const c = await app.$('path[data-f="39049"]').boundingBox();
  const mid = [c.x + c.width / 2, c.y + c.height / 2];
  await mouse.move(...mid);
  await mouse.down();
  await mouse.move(mid[0] + 12, mid[1], {steps: 3});
  await mouse.up();
  assert.equal(await app.$('#card').isVisible(), false, 'a short drag is not a click');
  await app.$('#zin').click();
  await app.$('#zin').click();
  const b = await app.$('#map').boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  const at = () => app.$('#map > g').getAttribute('transform');
  const start = await at();
  await mouse.move(x, y);
  await mouse.down();
  await mouse.move(x - 60, y - 40, {steps: 5});
  await mouse.up();
  assert.notEqual(await at(), start);
  assert.equal(await app.$('#card').isVisible(), false);
  await mouse.click(x, y);
  assert.equal(await app.$('#card').isVisible(), true, 'a click still opens one');
});
it('the home screen hint is only for iPhones that opened it in Safari', async ({phone}) => {
  const shown = async (o, init) => (await (await phone(o, init)).open()).$('#install').isVisible();
  assert.equal(await shown({}, null), true, 'Safari');
  assert.equal(await shown(), false, 'from the icon');
  assert.equal(await shown({userAgent: ANDROID}, null), false, 'Android');
});
it('fits a small phone, in dark mode too', async ({phone}) => {
  for (const colorScheme of ['light', 'dark']) {
    const app = await (await phone({viewport: {width: 360, height: 640}, colorScheme})).open();
    await app.county('39047');
    assert.ok((await app.page.evaluate(() => document.documentElement.scrollWidth)) <= 360);
  }
});
it('works on a computer, where a backup downloads', async ({phone}) => {
  const app = await (
    await phone(
      {
        viewport: {width: 1280, height: 800},
        isMobile: false,
        hasTouch: false,
        deviceScaleFactor: 1,
        userAgent: 'Mozilla/5.0 (X11; CrOS x86_64) Chrome/140',
      },
      null,
    )
  ).open();
  await app.$('#rows button[data-f="39035"]').click();
  await app.$('#mark').click();
  await app.count(1);
  await app.page.keyboard.press('Escape');
  assert.equal(await app.$('#card').isVisible(), false);
  const [d] = await Promise.all([
    app.page.waitForEvent('download'),
    (async () => {
      await app.$('#menuon').click();
      await app.$('#zip').click();
    })(),
  ]);
  assert.equal(d.suggestedFilename(), `ohio-courthouse-backup-${day}.zip`);
});
it('the tab in use is marked, and closing the card goes back to the row it came from', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  const on = () =>
    app.page.evaluate(() =>
      [...document.querySelectorAll('#tabs button')]
        .filter(b => b.getAttribute('aria-pressed') === 'true')
        .map(b => b.id),
    );
  const focus = () =>
    app.page.evaluate(() => document.activeElement.dataset.f || document.activeElement.id);
  assert.deepEqual(await on(), ['t-all']);
  for (const t of ['t-todo', 't-done', 't-all']) {
    await app.tap('#' + t);
    assert.deepEqual(await on(), [t]);
  }
  await app.county('39049');
  assert.equal(await focus(), 'card');
  await app.tap('#x');
  assert.equal(await focus(), '39049');
});
it('near me hides the search box, and brings back what was typed', async ({phone}) => {
  const app = await (await phone()).open();
  await app.$('#q').fill('lon');
  const found = await app.rows();
  assert.deepEqual(found, ['Madison']);
  await app.tap('#nearon');
  await app.$('#town').fill('lima');
  await app.tap('#hits li >> nth=0');
  await app.see('#found', /of Lima/);
  assert.equal(await app.$('#q').isVisible(), false);
  assert.ok((await app.rows()).length > 5, 'the search is not used');
  await app.tap('#nearoff');
  assert.equal(await app.$('#q').inputValue(), 'lon');
  assert.deepEqual(await app.rows(), found);
});
