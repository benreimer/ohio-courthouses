// The menu, and what happens when one part of the app fails.
import assert from 'node:assert/strict';
import {it, tempFile, until, VERSION} from './phone.js';
const isOpen = app => app.$('#menubox').isVisible();
const focus = app => app.page.evaluate(() => document.activeElement.id);
const friend = (name = 'sam', fips = '39007') =>
  tempFile(name + '.json', {visits: [{fips, visitedOn: '2026-01-05'}]});

it('the menu opens at the top, and closes with ×, Escape or a tap outside it', async ({phone}) => {
  const app = await (await phone()).open();
  assert.equal(await isOpen(app), false);
  assert.equal(await app.$('#menuon').getAttribute('aria-label'), 'Menu');
  for (const close of [
    () => app.$('#menuoff').tap(),
    () => app.page.keyboard.press('Escape'),
    () => app.page.touchscreen.tap(60, 8),
  ]) {
    await app.$('#menuon').tap();
    await until(() => isOpen(app), true);
    for (const s of ['#zip', '#menuoff']) assert.ok(await app.$(s).isVisible(), s);
    await close();
    await until(() => isOpen(app), false);
    assert.equal(await focus(app), 'menuon', 'back to where it was opened from');
  }
});
it('nothing behind the menu can be used, and Escape leaves the card open', async ({phone}) => {
  const app = await (await phone()).open();
  await app.county('39049');
  await app.page.evaluate(() => document.querySelector('#menuon').click());
  await until(() => isOpen(app), true);
  assert.equal(
    await app.page.evaluate(() => {
      document.querySelector('#q').focus();
      return document.activeElement.id;
    }),
    'menubox',
    'the page behind is out of reach',
  );
  await app.page.keyboard.press('Escape');
  await until(() => isOpen(app), false);
  assert.equal(await app.$('#card').isVisible(), true);
});
it('the menu fits a small phone, and × stays in reach', async ({phone}) => {
  const app = await (await phone({viewport: {width: 320, height: 568}})).open();
  assert.ok(
    (await app.page.evaluate(() => document.documentElement.scrollWidth)) <= 320,
    'with the longest message at the top',
  );
  await app.merge(friend(), 'A friend with quite a long name to fit');
  assert.deepEqual(
    await app.page.evaluate(() =>
      ['html', '#menubox', '.top header'].filter(s => {
        const e = document.querySelector(s);
        return e.scrollWidth > e.clientWidth;
      }),
    ),
    [],
    'nothing sticks out sideways',
  );
  assert.ok(
    await app.page.evaluate(() => {
      document.querySelector('#menubox').scrollTop = 0;
      const top = s => document.querySelector(s).getBoundingClientRect();
      return (
        top('#menuoff').top < top('#menubox h2').bottom &&
        top('#menuoff').bottom > top('#menubox h2').top
      );
    }),
    '× is level with the first heading',
  );
  await app.$('#version').scrollIntoViewIfNeeded();
  const at = s =>
    app.$(s).evaluate(e => {
      const r = e.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return r.top >= 0 && r.bottom <= innerHeight && e.contains(hit);
    });
  assert.equal(await at('#version'), true, 'the end can be reached');
  assert.equal(await at('#menuoff'), true, 'so can ×');
  await app.$('#menuoff').tap();
  await until(() => isOpen(app), false);
});
it('closing the menu forgets anything half done', async ({phone}) => {
  const app = await (await phone()).open();
  await app.merge(friend(), 'Sam');
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.see('#ask', /^Remove Sam\?/);
  await app.page.keyboard.press('Escape');
  await until(() => app.$('#ask').count(), 0);
  assert.equal(await app.$('#menubox').isVisible(), true, 'only the question closes');
  await app.$('#menuoff').tap();
  await app.$('#menuon').tap();
  await app.tap('#pallist button[aria-label="Rename Sam"]');
  assert.equal(await app.$('#palform').isVisible(), true);
  await app.$('#menuoff').tap();
  await app.$('#menuon').tap();
  assert.equal(await app.$('#palform').count(), 0);
  assert.equal((await app.stored('friends')).length, 1);
});
it('the maps app can be chosen in the menu or on the card, and is kept', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.county('39041');
  const both = async () => [await app.$('#app').inputValue(), await app.$('#app2').inputValue()];
  assert.deepEqual(await both(), ['apple', 'apple']);
  await app.see('#news', `Version ${VERSION}`);
  await app.$('#menuon').tap();
  await app.$('#app2').selectOption('waze');
  assert.deepEqual(await both(), ['waze', 'waze']);
  await app.county('39049');
  assert.match(await app.$('#go').getAttribute('href'), /^https:\/\/waze\.com/);
  await app.$('#app').selectOption('google');
  assert.deepEqual(await both(), ['google', 'google']);
  await until(
    async () => (await app.stored('settings')).find(s => s.id === 'mapsApp')?.value,
    'google',
  );
  await app.close();
  app = await p.open();
  await app.county('39041');
  assert.deepEqual(await both(), ['google', 'google']);
});
it('if the list fails, the app says so, and a backup can still be made', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.page.evaluate(() => {
    Date.prototype.toLocaleDateString = () => {
      throw new Error('made up');
    };
  });
  await app.$('#t-done').tap();
  await app.see('.failed', /^The list stopped working\. Your visits are safe on this phone\./);
  await app.count(1);
  assert.equal((await app.stored('visits')).length, 1);
  await app.backup();
  await app.$('#menuoff').tap();
  await app.$('.failed button').tap();
  await app.count(1);
  await until(async () => (await app.rows()).length, 88, 'back to normal after a reload');
});
it('if one section of the menu fails, the others keep working', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.merge(friend(), 'Sam');
  await app.page.evaluate(() => {
    Date.prototype.toLocaleTimeString = () => {
      throw new Error('made up');
    };
  });
  await app.$('#app2').selectOption('waze');
  await app.see('.failed', /^Friends stopped working\./);
  assert.equal(await app.$('#zip').isEnabled(), true);
  await app.tap('#csv');
  await app.see('#told', /^(Backup|Spreadsheet) made\./);
  assert.equal((await app.rows()).length, 88);
});
