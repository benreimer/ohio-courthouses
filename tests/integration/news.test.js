// The version number in the menu opens a list of what changed.
import assert from 'node:assert/strict';
import {it, loseSignal, until, VERSION} from './phone.js';
const shown = app => app.$('#changes').isVisible();
const said = app => app.$('#news').getAttribute('aria-expanded');
const onScreen = (app, s) =>
  app
    .$(s)
    .first()
    .evaluate(e => {
      const r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    });

it('tapping the version shows what changed, and tapping it again hides that', async ({phone}) => {
  const app = await (await phone()).open();
  await app.tap('#menuon');
  assert.equal(await app.text('#news'), `Version ${VERSION}`);
  assert.equal(await shown(app), false);
  assert.equal(await said(app), 'false');
  await app.tap('#news');
  await until(() => shown(app), true);
  assert.equal(await said(app), 'true');
  assert.match(
    await app.$('#changes h3').first().innerText(),
    new RegExp(`^${VERSION.replaceAll('.', '\\.')}\\s+[A-Z][a-z]{2} \\d{1,2}, 20\\d\\d$`),
    'this version first, with its date',
  );
  await until(() => onScreen(app, '#changes h3'), true, 'the newest is in view without scrolling');
  assert.equal(await onScreen(app, '#news'), true, 'so is the version');
  assert.ok((await app.$('#changes li').count()) >= 4);
  assert.match(await app.text('#changes'), /Each tab shows how many courthouses it holds\./);
  await app.tap('#news');
  await until(() => shown(app), false);
  assert.equal(await said(app), 'false');
});
it('closing the menu closes what changed', async ({phone}) => {
  const app = await (await phone()).open();
  await app.tap('#menuon');
  await app.tap('#news');
  await until(() => shown(app), true);
  await app.$('#menuoff').tap();
  await app.$('#menuon').tap();
  assert.equal(await shown(app), false);
});
it('what changed can be read with no signal', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await until(
    () => app.page.evaluate(() => caches.keys()),
    k => k.includes(VERSION),
  );
  await app.close();
  loseSignal();
  app = await p.open();
  await app.tap('#menuon');
  await app.tap('#news');
  await until(() => shown(app), true);
  assert.match(await app.text('#changes'), /A Menu button at the top/);
});
it('what changed fits a small phone, is easy to tap, and can be read to the end', async ({
  phone,
}) => {
  const app = await (await phone({viewport: {width: 320, height: 568}})).open();
  await app.tap('#menuon');
  for (const b of ['#news', '#check']) {
    const box = await app.$(b).boundingBox();
    assert.ok(box.height >= 44 && box.width >= 44, b + JSON.stringify(box));
  }
  await app.tap('#news');
  await until(() => shown(app), true);
  assert.deepEqual(
    await app.page.evaluate(() =>
      ['#menubox', '#settings', '#changes'].filter(s => {
        const e = document.querySelector(s);
        return e.scrollWidth > e.clientWidth;
      }),
    ),
    [],
    'nothing sticks out sideways',
  );
  await app.$('#changes li').last().scrollIntoViewIfNeeded();
  assert.equal(
    await app
      .$('#changes li')
      .last()
      .evaluate(e => {
        const r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      }),
    true,
  );
  await app.$('#menuoff').tap();
  await until(() => app.$('#menubox').isVisible(), false, '× is still in reach');
});
