// The number on each of the three tabs: always how many courthouses that tab opens.
import assert from 'node:assert/strict';
import {it, statehouse, tempFile, until} from './phone.js';
const read = app =>
  app.page.evaluate(() =>
    [...document.querySelectorAll('#tabs button')].map(b =>
      b.textContent.replace(/\s+/g, ' ').trim(),
    ),
  );
const tabs = (app, all, todo, done, message) =>
  until(() => read(app), [`All ${all}`, `Not visited ${todo}`, `Visited ${done}`], message);
const opens = async app => {
  const n = [];
  for (const t of ['all', 'todo', 'done']) {
    await app.tap('#t-' + t);
    n.push((await app.rows()).length);
  }
  await app.tap('#t-all');
  return n;
};

it('each tab shows how many courthouses it holds, and keeps up', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await tabs(app, 88, 88, 0);
  await app.mark('39049');
  await app.mark('39097');
  await tabs(app, 88, 86, 2, 'after marking two');
  assert.deepEqual(await opens(app), [88, 86, 2]);
  await app.county('39049');
  await app.tap('#drop');
  await app.yes();
  await tabs(app, 88, 87, 1, 'after removing one');
  await app.tap('#back');
  await tabs(app, 88, 86, 2, 'after undoing that');
  await until(() => app.visit('39049'), Boolean);
  await app.close();
  app = await p.open();
  await tabs(app, 88, 86, 2, 'after opening the app again');
});
it('with near me on, the tabs count what is in range', async ({phone}) => {
  const app = await (await phone({permissions: ['geolocation'], geolocation: statehouse})).open();
  await app.mark('39041');
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await tabs(app, 17, 16, 1);
  assert.deepEqual(await opens(app), [17, 16, 1]);
  await app.$('#miles').fill('30');
  await app.$('#miles').blur();
  await tabs(app, 6, 5, 1, 'a shorter distance');
  await app.tap('#nearoff');
  await tabs(app, 88, 87, 1, 'near me off again');
});
it('while searching, the tabs count the matches', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.$('#q').fill('columb');
  await tabs(app, 2, 1, 1);
  assert.deepEqual(await opens(app), [2, 1, 1]);
  await app.$('#q').fill('zzz');
  await tabs(app, 0, 0, 0);
  await app.$('#q').fill('');
  await tabs(app, 88, 87, 1);
});
it('the tabs go by the goal: yours, or together with friends', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.merge(
    tempFile('sam.json', {
      visits: [
        {fips: '39007', visitedOn: '2026-01-05'},
        {fips: '39001', visitedOn: '2026-01-06'},
      ],
    }),
    'Sam',
  );
  await tabs(app, 88, 87, 1, 'yours');
  await app.tap('#g-all');
  await tabs(app, 88, 86, 2, 'together');
  assert.deepEqual(await opens(app), [88, 86, 2]);
  await app.tap('#g-mine');
  await tabs(app, 88, 87, 1, 'yours again');
});
it('no numbers are shown when the visits could not be read', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await tabs(app, 88, 88, 0);
  await app.close();
  await p.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new Error('made up');
    };
  });
  app = await p.open(false);
  await app.see('#note', /won't let the app save visits/);
  assert.equal((await app.rows()).length, 88);
  assert.deepEqual(await read(app), ['All', 'Not visited', 'Visited'], '0 visited would be untrue');
});
it('when the visits could not be read, whatever needs them is off and looks it', async ({
  phone,
}) => {
  const p = await phone();
  await p.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new Error('made up');
    };
  });
  const app = await p.open(false);
  await app.see('#note', /won't let the app save visits/);
  const off = ids =>
    app.page.evaluate(
      ids =>
        ids.filter(id => {
          const e = document.getElementById(id);
          const seen = e.closest('label') ?? e;
          return !e.disabled || getComputedStyle(seen).opacity > 0.75;
        }),
      ids,
    );
  await app.tap('#menuon');
  assert.deepEqual(await off(['zip', 'csv', 'old', 'pal']), []);
  await app.county('39041'); // a county with a second building
  assert.deepEqual(await off(['mark', 'date', 'seen']), []);
});
it('the numbers fit small phones, and are read out with the tab', async ({phone}) => {
  for (const width of [320, 360, 390]) {
    const app = await (await phone({viewport: {width, height: 640}})).open();
    await app.tap('#t-todo');
    await app.page.getByRole('button', {name: 'Not visited 88', exact: true}).waitFor();
    const out = await app.page.evaluate(() =>
      [...document.querySelectorAll('#tabs button')]
        .filter(b => {
          const n = b.querySelector('small')?.getBoundingClientRect();
          const r = b.getBoundingClientRect();
          return (
            !n ||
            !n.width ||
            n.left < r.left ||
            n.right > r.right ||
            n.top < r.top ||
            n.bottom > r.bottom ||
            b.scrollWidth > b.clientWidth
          );
        })
        .map(b => b.id),
    );
    assert.deepEqual(out, [], `at ${width}`);
  }
});
it('every tab stays on one line, so the list never jumps when another tab is opened', async ({
  phone,
}) => {
  for (const width of [320, 360, 375, 390]) {
    const app = await (await phone({viewport: {width, height: 640}})).open();
    // the same letters on every test computer
    await app.page.addStyleTag({
      content: '#tabs button{font-family:"Liberation Sans",Arial,sans-serif}',
    });
    await app.mark('39049');
    const high = [];
    for (const t of ['all', 'todo', 'done']) {
      await app.tap('#t-' + t);
      high.push(await app.page.evaluate(() => document.querySelector('#tabs').offsetHeight));
    }
    assert.deepEqual(high, [46, 46, 46], `at ${width}`);
  }
});
