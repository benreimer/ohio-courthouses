// Everything: the courthouses and the other places on one map, with a switch for each list.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ANDROID, it, tempFile, until} from './phone.js';
import {service} from './roads.js';
const sites = JSON.parse(
  fs.readFileSync(new URL('../../app/public/presidential.json', import.meta.url), 'utf8'),
);
const setting = async (app, id) => (await app.stored('settings')).find(s => s.id === id)?.value;
const fileOf = (places, more = {}) =>
  tempFile('visits.json', {
    format: 4,
    visits: places.map(place => ({place, visitedOn: '2026-07-04'})),
    ...more,
  });
const bring = async (app, file) => {
  await app.give('#old', file);
  await app.see('#told', / added\.$/);
  await app.tap('#menuoff');
};
// the middle of what is drawn, and how big it is
const spots = (app, what) =>
  app.$(what).evaluateAll(all =>
    all
      .map(x => x.getBoundingClientRect())
      .filter(b => b.width)
      .map(b => ({x: b.x + b.width / 2, y: b.y + b.height / 2, wide: b.width, high: b.height})),
  );
const mark = async (app, id) => (await spots(app, `[data-p="${id}"] circle`))[0];
const touch = (app, {x, y}) => app.page.touchscreen.tap(x, y);
const drawn = async app => [
  await app.$('#map .mark').count(),
  await app.$('#rows li').count(),
  (await app.text('#count')).replace(/\s+/g, ' ').trim(),
];
const ends = async (app, from, to) => {
  for (const [side, town] of [
    ['from', from],
    ['to', to],
  ]) {
    await app.$(`#${side}town`).fill(town);
    await app.tap(`#${side}townhits li >> nth=0`);
  }
};

it('the third card on the start screen opens all of it, with one count', async ({phone}) => {
  const app = await (await phone()).open(true, null);
  await app.see('#go-everything', /^Everything\s+0 of 106\s+106 to go$/);
  await app.tap('#go-everything');
  await app.see('h1', 'Everything');
  await app.see('#note', "Tap a county or a dot once you've been there.");
  assert.deepEqual(await drawn(app), [18, 106, '0 of 106']);
  await app.mark('39049');
  await app.mark('oh-taft-home');
  await app.count(2);
  assert.equal(await app.$('.co.lit').count(), 1);
  assert.equal(await app.$('#map .mark.lit').count(), 1);
  await app.tap('#t-done');
  assert.deepEqual(
    (await app.rows()).map(r => r.split(/\s{2,}|\n/)[0]),
    ['Franklin County Courthouse', 'Taft National Historic Site'],
  );
  await app.tap('#lists');
  await app.see('#go-courthouse', /1 of 88/);
  await app.see('#go-presidential', /1 of 18/);
  await app.see('#go-everything', /2 of 106/);
});
it('a switch takes its list off the map, the rows and the count, and is still off the next time', async ({
  phone,
}) => {
  const p = await phone();
  let app = await p.open(true, 'everything');
  await bring(app, fileOf(['39049', '39001', 'oh-taft-home']));
  await app.see('#on-courthouse', /^Courthouses\s+2 of 88$/);
  await app.see('#on-presidential', /^Presidential\s+1 of 18$/);
  await app.tap('#on-presidential');
  await until(() => drawn(app), [0, 88, '2 of 88']);
  assert.equal(await app.$('#on-presidential').getAttribute('aria-pressed'), 'false');
  await app.see('#on-presidential', /1 of 18/);
  await app.see('#rows li >> nth=0', /^Adams County Courthouse/);
  await until(() => setting(app, 'off'), ['presidential']);
  await app.close();
  app = await p.open(true, null);
  await app.see('h1', 'Everything');
  await app.count(2);
  // the last one that is on: the others take its place
  await app.tap('#on-courthouse');
  await until(() => drawn(app), [18, 18, '1 of 18']);
  assert.equal(await app.$('.co.lit').count(), 0);
  await app.tap('#lists');
  await app.see('#go-everything', /3 of 106/);
  await app.choose('courthouse');
  assert.equal(await app.$('#switches').count(), 0, 'a list by itself has no switches');
  await app.count(2);
});
it('a tap in a county opens its courthouse, one on a mark opens that, and one beside a mark asks', async ({
  phone,
}) => {
  const app = await (await phone()).open(true, 'everything');
  const pick = async () => (await app.$('#pick').getAttribute('d')).length;
  // Sandusky County has the Hayes site in its middle
  const county = await app.$('path[data-f="39143"]').evaluate(x => {
    const b = x.getBoundingClientRect();
    return {x: b.x, y: b.y, wide: b.width, high: b.height};
  });
  const hayes = await mark(app, 'oh-hayes-library');
  await touch(app, hayes);
  await app.see('#who', 'Hayes Library & Museums');
  assert.ok((await pick()) > 10, 'with a ring around it');
  await app.tap('#x');
  await app.page.evaluate(() => scrollTo(0, 0));
  await touch(app, {x: hayes.x + 14, y: hayes.y});
  await app.see('#whichtitle', 'Which one?');
  assert.deepEqual(await app.$('#which li b').allInnerTexts(), [
    'Hayes Library & Museums',
    'Sandusky County Courthouse',
  ]);
  await app.$('#which li button:has-text("Sandusky")').tap();
  await app.see('#who', /^Sandusky/);
  assert.ok((await pick()) > 100, 'with the outline of its county');
  await app.tap('#x');
  await app.page.evaluate(() => scrollTo(0, 0));
  assert.ok(county.wide > 25);
  const adams = (await spots(app, 'path[data-f="39001"]'))[0];
  await touch(app, adams);
  await app.see('#who', /^Adams/);
});
it('a trip can stop at both, and has all its stops when one list is switched off', async ({
  phone,
}) => {
  const p = await phone({userAgent: ANDROID});
  await p.addInitScript(service);
  const app = await p.open(true, 'everything');
  const isSite = s => sites.some(x => s.endsWith(x.main.name));
  const look = async () => {
    await app.tap('#plan');
    await app.tap('#custom');
  };
  await look();
  await ends(app, 'columbus', 'cleveland');
  await app.$('#miles').fill('30');
  await app.see('#look', 'Find places');
  await app.tap('#look');
  await app.see('#tripsum', /^\d+ stops · /);
  const stops = await app.stops();
  assert.ok(stops.some(isSite) && !stops.every(isSite), stops.join());
  assert.equal(await app.$('#stops circle').count(), stops.length);
  // no name of a county is on a number, whatever the size
  for (let zoom = 0; zoom < 2; zoom++) {
    const names = (await spots(app, '#names text')).filter(n => n.wide);
    for (const n of names)
      for (const s of await spots(app, '#stops circle'))
        assert.ok(
          Math.abs(n.x - s.x) > (n.wide + s.wide) / 2 - 3 ||
            Math.abs(n.y - s.y) > (n.high + s.high) / 2 - 5,
          `zoomed in ${zoom} times, a name is on a number`,
        );
    await app.tap('#zin');
  }
  await app.tap('#keep');
  await app.$('#ownname').fill('Both');
  await app.tap('#ownok');
  await app.see('#trip h2', 'Both');
  await app.tap('#tripoff');
  await app.tap('#on-presidential');
  await until(() => app.$('#map .mark').count(), 0);
  await app.tap('#plan');
  await app.tap('#mytrips li button >> nth=0');
  await app.see('#trip h2', 'Both');
  assert.deepEqual(await app.stops(), stops);
  await app.look('with a trip');
  await app.tap('#goback');
  // the form only looks for what is on
  await app.tap('#custom');
  await ends(app, 'columbus', 'cleveland');
  await app.see('#look', 'Find courthouses');
  await app.tap('#look');
  await app.see('#tripsum', /^\d+ stops · /);
  const fewer = await app.stops();
  assert.ok(fewer.length < stops.length && !fewer.some(isSite), fewer.join());
  await app.tap('#tripoff');
  // it is on neither list by itself
  for (const list of ['courthouse', 'presidential']) {
    await app.tap('#lists');
    await app.choose(list);
    await app.tap('#plan');
    await app.see('#custom', /^Custom trip/);
    assert.doesNotMatch(await app.text('#trip'), /Both/, list);
    await app.tap('#tripoff');
  }
});
it('your numbers have a bar for each list, and the badges', async ({phone}) => {
  const app = await (await phone()).open(true, 'everything');
  await bring(app, fileOf(['39001', '39049', 'oh-hayes-library', 'oh-taft-home']));
  await app.tap('#count button');
  await app.see('#tiles', /^Visited\s+4 of 106\s+102 to go/);
  const said = (await app.text('#numbers')).replace(/\s+/g, ' ');
  assert.match(said, /By type Courthouses 2 of 88 Presidential 2 of 18/);
  assert.equal(await app.$('#badges li').count(), 16);
  await app.look('with your numbers');
  // the picture of a badge says how many courthouses there are, and not how many places
  const picture = async nth => {
    await app.$('#badges').getByRole('button', {name: 'Share First courthouse'}).tap();
    await until(() => app.page.evaluate(() => self.shared.length), nth);
    return app.shared();
  };
  const here = await picture(1);
  await app.$('#numbersoff').tap();
  await app.tap('#lists');
  await app.choose('courthouse');
  await app.tap('#count button');
  assert.ok(here.equals(await picture(2)), 'the same picture as with only the courthouses');
  await app.$('#numbersoff').tap();
});
it('near me, friends and every size of map: no mark, dot or number of friends covers another', async ({
  phone,
}) => {
  const [latitude, longitude] = [40.3, -83.07];
  const p = await phone({
    permissions: ['geolocation'],
    geolocation: {latitude, longitude, accuracy: 20},
  });
  const app = await p.open(true, 'everything');
  const places = ['39041', '39151', '39015', 'oh-hayes-birthplace', 'oh-taft-home'];
  for (const [name, owner] of [
    ['Sam', 'u-fedcba9876543210'],
    ['Kit', 'u-fedcba9876543211'],
  ])
    await app.merge(fileOf(places, {owner}), name);
  await app.tap('#menuoff');
  await app.tap('#nearon');
  await app.see('#found', /^\d+ places within 50 miles of where you are, none visited yet\.$/);
  await app.look('with friends and near me');
  for (let zoom = 0; zoom < 4; zoom++) {
    const all = await spots(app, '#map .mark circle, #map .dot, #several circle');
    assert.ok(all.length > 20, `${all.length}`);
    let least = Infinity;
    for (const [i, a] of all.entries())
      for (const b of all.slice(i + 1))
        least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y) - (a.wide + b.wide) / 2);
    assert.ok(least > -2.5, `zoomed in ${zoom} times, two cover each other by ${-least}`);
    if (zoom < 3) await app.tap('#zin');
  }
});
it('all of it fits a small phone, sideways, a big one and a dark one', async ({phone}) => {
  for (const o of [
    {viewport: {width: 320, height: 568}},
    {viewport: {width: 844, height: 390}},
    {viewport: {width: 1180, height: 820}},
    {colorScheme: 'dark'},
  ]) {
    const app = await (await phone(o)).open(true, null);
    await app.look('on the start screen');
    await app.tap('#go-everything');
    await app.look('with everything');
    const tall = (await spots(app, '#switches button')).map(b => Math.round(b.high));
    assert.ok(Math.min(...tall) >= 44, `${tall}`);
    await app.tap('#on-presidential');
    await app.look('with one of them off');
    await app.close();
  }
});
