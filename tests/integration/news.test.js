// The version number in the menu opens what changed, in a panel on top of the menu.
import assert from 'node:assert/strict';
import {it, loseSignal, tempFile, until, VERSION} from './phone.js';
import {CHANGES} from '../../app/updates/changes.ts';
const shown = app => app.$('#whatsnew').isVisible();
const menuAt = app => app.page.evaluate(() => document.querySelector('#menubox').scrollTop);
async function open(phone, options) {
  const app = await (await phone(options)).open();
  await app.tap('#menuon');
  await app.tap('#news');
  await until(() => shown(app), true);
  return app;
}

it('tapping the version opens what changed on top of the menu, with an × of its own', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.tap('#menuon');
  assert.equal(await app.text('#news'), `Version ${VERSION}`);
  assert.equal(await shown(app), false);
  await app.$('#news').scrollIntoViewIfNeeded();
  const at = await menuAt(app);
  await app.tap('#news');
  await app.page.getByRole('dialog', {name: "What's new"}).waitFor();
  assert.match(
    await app.$('#changes h3').first().innerText(),
    new RegExp(
      `^${VERSION.replaceAll('.', '\\.')}\\s+[A-Z][a-z]{2} \\d{1,2}, 20\\d\\d · this version$`,
    ),
    'this version first, with its date',
  );
  const latest = CHANGES.slice(0, 5);
  assert.deepEqual(
    (await app.$('#changes h3').allInnerTexts()).map(t => t.split(/\s/)[0]),
    latest.map(c => c.version),
    'the last five versions, newest first',
  );
  assert.equal(await app.$('#changes h3').filter({hasText: 'this version'}).count(), 1);
  assert.deepEqual(
    await app.$('#changes li').allInnerTexts(),
    latest.flatMap(c => c.notes),
    'with every note they have',
  );
  assert.equal(await app.$('#menubox').isVisible(), true, 'the menu is still behind it');
  await app.tap('#newsoff');
  await until(() => shown(app), false);
  assert.equal(await app.$('#menubox').isVisible(), true);
  assert.equal(await menuAt(app), at, 'and has not moved');
  assert.equal(await app.page.evaluate(() => document.activeElement.id), 'news');
});
it('Escape or a tap outside closes what changed, and leaves the menu as it was', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.merge(
    tempFile('sam.json', {visits: [{fips: '39001', visitedOn: '2026-01-05'}]}),
    'Sam',
  );
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  await app.$('#palname').fill('Samuel');
  await app.tap('#check');
  await app.see('#checked', /^You have the latest version/);
  for (const close of [
    () => app.page.keyboard.press('Escape'),
    () => app.page.touchscreen.tap(195, 20),
  ]) {
    await app.tap('#news');
    await until(() => shown(app), true);
    await close();
    await until(() => shown(app), false);
    assert.equal(await app.$('#menubox').isVisible(), true);
    assert.equal(await app.$('#palname').inputValue(), 'Samuel', 'what was being typed');
    await app.see('#checked', /^You have the latest version/, 'and the answer to a check');
  }
  await app.tap('#menuoff');
  await app.tap('#menuon');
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
  assert.ok((await app.text('#changes')).includes(CHANGES[0].notes[0]));
});
it('what changed fits a small phone, is easy to tap, and can be read to the end', async ({
  phone,
}) => {
  const app = await open(phone, {viewport: {width: 320, height: 568}});
  const tall = async s => {
    const box = await app.$(s).boundingBox();
    assert.ok(box.height >= 44 && box.width >= 44, s + JSON.stringify(box));
  };
  await tall('#newsoff');
  assert.deepEqual(
    await app.page.evaluate(() =>
      ['#whatsnew', '#changes'].filter(s => {
        const e = document.querySelector(s);
        return e.scrollWidth > e.clientWidth;
      }),
    ),
    [],
    'nothing sticks out sideways',
  );
  const last = app.$('#changes li').last();
  await last.scrollIntoViewIfNeeded();
  assert.equal(
    await last.evaluate(e => {
      const r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    }),
    true,
  );
  await app.look('at the end of the notes');
  await app.$('#newsoff').tap();
  await until(() => shown(app), false, 'the × is still in reach');
  for (const s of ['#news', '#check']) await tall(s);
  await app.$('#menuoff').tap();
  await until(() => app.$('#menubox').isVisible(), false);
});
it('on a computer what changed is in the middle, like the menu', async ({phone}) => {
  const app = await open(phone, {viewport: {width: 1200, height: 800}});
  const box = await app.$('#whatsnew').boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - 600) < 12 && box.width < 560, JSON.stringify(box));
});
