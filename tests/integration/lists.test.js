// Courthouses and presidential sites: the start screen that asks which, and the second list with
// its marks on the map.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ANDROID, day, it, loseSignal, tempFile, until} from './phone.js';
import {service} from './roads.js';
const sites = JSON.parse(
  fs.readFileSync(new URL('../../app/public/presidential.json', import.meta.url), 'utf8'),
);
const ids = sites.map(s => s.id);
const setting = async (app, id) => (await app.stored('settings')).find(s => s.id === id)?.value;
const title = (app, want) => app.see('h1', want);
// a backup with a visit to each of these
const fileOf = (places, visitedOn = '2026-07-04') =>
  tempFile('visits.json', {format: 4, visits: places.map(place => ({place, visitedOn}))});
const bring = async (app, file) => {
  await app.give('#old', file);
  await app.see('#told', / added\.$/);
  await app.tap('#menuoff');
};
const mark = (app, id) =>
  app.page.evaluate(id => {
    const b = document.querySelector(`[data-p="${id}"] circle`).getBoundingClientRect();
    return {x: b.x + b.width / 2, y: b.y + b.height / 2, wide: b.width};
  }, id);
const look = (app, id) => app.$(`[data-p="${id}"] .mark`).getAttribute('class');
const touch = (app, {x, y}) => app.page.touchscreen.tap(x, y);
const between = (a, b) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});
const sam = {
  format: 4,
  owner: 'u-fedcba9876543210',
  visits: ['oh-hayes-library', 'oh-taft-home', '39001'].map(place => ({
    place,
    visitedOn: '2026-05-01',
  })),
};

it('the first time it asks which list, and from then on it opens the last one', async ({phone}) => {
  const p = await phone();
  let app = await p.open(true, null);
  await app.see('#start h1', 'What are you visiting?');
  await app.see('#go-courthouse', /^Courthouses\s+0 of 88\s+88 to go$/);
  await app.see('#go-presidential', /^Presidential sites\s+0 of 18\s+18 to go$/);
  assert.equal(await app.$('#start svg .co').count(), 3 * 88, 'a small map on each');
  await app.tap('#go-presidential');
  await title(app, 'Presidential sites');
  await app.count(0);
  await app.see('#count', /of 18/);
  await app.see('#note', "Tap a dot once you've been there.");
  assert.equal(await app.page.evaluate(() => document.activeElement.id), 'lists');
  await until(() => setting(app, 'list'), 'presidential');
  await app.close();
  app = await p.open(true, null);
  await title(app, 'Presidential sites');
  assert.equal(await app.$('#start').count(), 0);
});
it('each list has its own map, count, rows and search, and the title leads from one to the other', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.count(1);
  await title(app, 'Courthouses');
  assert.equal(await app.$('#map .mark').count(), 0);
  await app.tap('#lists');
  await app.see('#go-courthouse', /1 of 88/);
  await app.choose('presidential');
  assert.equal(await app.$('#map .mark').count(), 18);
  assert.equal(await app.$('#rows li').count(), 18);
  await app.see('#rows li >> nth=0', /^William Henry Harrison Tomb\s+North Bend/);
  await app.see('#tabs', /All 18\s*Not visited 18\s*Visited 0/);
  assert.equal(await app.$('.co.lit').count(), 0, 'no county is filled');
  await app.$('#q').fill('mckinley');
  await until(() => app.$('#rows li').count(), 4);
  await app.$('#q').fill('canton');
  await until(() => app.$('#rows li').count(), 2);
  await app.$('#q').fill('xyz');
  await app.see('#none', 'No site, town or president matches “xyz”.');
  await app.$('#q').fill('');
  await app.tap('#t-done');
  await app.see('#none', 'No visits yet. Tap a site to log your first one.');
  await app.tap('#lists');
  await app.choose('courthouse');
  await app.count(1);
  assert.equal(await app.$('#rows li').count(), 1, 'the tab that was on stays on');
});
it('a site has a card with its president, its story and its website, and a visit like any other', async ({
  phone,
}) => {
  const p = await phone();
  let app = await p.open(true, 'presidential');
  await app.county('oh-grant-birthplace');
  await app.see('#who', 'Grant Birthplace');
  await app.see('#where', '1551 State Route 232, Moscow');
  await app.see('#fact', 'Ulysses S. Grant.');
  await app.see('#history', /^Grant was born in this small house in 1822\./);
  assert.match(await app.$('#web').getAttribute('href'), /^https:\/\/ohiohistory\.org\//);
  await app.$('#app').selectOption('google');
  assert.match(await app.$('#go').getAttribute('href'), /destination_place_id=ChIJL0OilHcLQYgR/);
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  assert.equal(await app.$('#earned .badge').count(), 0, 'badges are about courthouses');
  await app.$('#notes').fill('Small house');
  await app.$('#notes').blur();
  await app.addPhotos('pic1.jpg');
  await app.tap('#x');
  await app.count(1);
  await app.see('#note', '17 to go.');
  assert.equal(await look(app, 'oh-grant-birthplace'), 'mark lit');
  assert.equal(await app.$('[data-p="oh-grant-birthplace"] path').count(), 1, 'with a check');
  await app.close();
  loseSignal();
  app = await p.open();
  await app.count(1);
  assert.equal((await app.visit('oh-grant-birthplace')).notes, 'Small house');
  await app.county('oh-grant-birthplace');
  await app.tap('#drop');
  await app.see('#ask', /Grant Birthplace, /);
  await app.yes();
  await app.tap('#x');
  await app.count(0);
});
it('a tap on a mark opens it, and one between two marks asks which one', async ({phone}) => {
  const app = await (await phone()).open(true, 'presidential');
  await touch(app, await mark(app, 'oh-hayes-library'));
  await app.see('#who', 'Hayes Library & Museums');
  assert.ok((await app.$('#pick').getAttribute('d')).length > 10, 'with a ring around it');
  await app.tap('#x');
  await app.page.evaluate(() => scrollTo(0, 0));
  const [a, b] = [await mark(app, 'oh-mckinley-museum'), await mark(app, 'oh-first-ladies')];
  const apart = Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(apart > 17, `two sites in one town are ${apart} apart`);
  await touch(app, between(a, b));
  await app.see('#whichtitle', 'Which one?');
  await app.look('with the question');
  assert.deepEqual((await app.$('#which li b').allInnerTexts()).sort(), [
    'First Ladies National Historic Site',
    'McKinley Museum & Memorial',
  ]);
  await app.$('#whichno').tap();
  await until(() => app.$('#which').count(), 0);
  await touch(app, between(a, b));
  await app.$('#which li button:has-text("First Ladies")').tap();
  await app.see('#who', 'First Ladies National Historic Site');
});
it('no two marks cover each other, however far the map is zoomed in, and a county with one opens it', async ({
  phone,
}) => {
  const app = await (await phone()).open(true, 'presidential');
  const closest = () =>
    app.page.evaluate(() => {
      const all = [...document.querySelectorAll('#map .mark circle')].map(c => {
        const b = c.getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2];
      });
      return Math.min(
        ...all.flatMap((a, i) => all.slice(i + 1).map(b => Math.hypot(a[0] - b[0], a[1] - b[1]))),
      );
    });
  for (let zoom = 0; zoom < 4; zoom++) {
    const near = await closest();
    assert.ok(near > 18.5, `zoomed in ${zoom} times, two are ${near} apart`);
    if (zoom < 3) await app.tap('#zin');
  }
  for (let i = 0; i < 3; i++) await app.tap('#zout');
  // Sandusky County has the Hayes site and nothing else, and Adams County has none
  const middle = f =>
    app.page.evaluate(f => {
      const b = document.querySelector(`path[data-f="${f}"]`).getBoundingClientRect();
      return {x: b.x + b.width * 0.15, y: b.y + b.height * 0.8};
    }, f);
  await touch(app, await middle('39001'));
  assert.equal(await app.$('#card').count(), 0);
  await touch(app, await middle('39143'));
  await app.see('#who', 'Hayes Library & Museums');
});
it('friends show in their color on the marks, and the key has the same marks', async ({phone}) => {
  const app = await (await phone()).open(true, 'presidential');
  await bring(app, fileOf(['oh-hayes-library', 'oh-harding-home']));
  await app.merge(tempFile('sam.json', sam), 'Sam');
  await app.tap('#menuoff');
  await until(() => look(app, 'oh-hayes-library'), 'mark both gold');
  assert.equal(await look(app, 'oh-taft-home'), 'mark pal gold');
  assert.equal(await look(app, 'oh-harding-home'), 'mark lit');
  assert.equal(await look(app, 'oh-garfield-home'), 'mark');
  await app.see('#key', /Only you 1\s*Both 1\s*Only Sam 1/);
  assert.equal(await app.$('#key .mark').count(), 3);
  await app.tap('#g-all');
  await app.count(3);
  await app.tap('#lists');
  await app.see('#go-presidential', /3 of 18/);
  await app.see('#go-courthouse', /1 of 88/);
  // a county you share has stripes on the small map as well, in colors that are in the app
  await app.choose('courthouse');
  await bring(app, fileOf(['39001']));
  await app.tap('#lists');
  const stripes = await app
    .$('#start pattern rect')
    .evaluateAll(all => all.map(r => getComputedStyle(r).fill));
  assert.equal(stripes.length, 2 * 2, 'two on each of the maps that have it');
  assert.ok(!stripes.includes('rgb(0, 0, 0)'), stripes.join());
});
it('near me works on the list that is open, and stays on from one to the other', async ({
  phone,
}) => {
  const [latitude, longitude] = sites.find(s => s.id === 'oh-harding-memorial').main.at;
  const marion = {latitude, longitude, accuracy: 20};
  const p = await phone({permissions: ['geolocation'], geolocation: marion});
  const app = await p.open(true, 'presidential');
  await app.see('#nearon', 'Show sites near me');
  await app.tap('#nearon');
  await app.see('#found', /^4 sites within 50 miles of where you are, none visited yet\.$/);
  assert.deepEqual(
    (await app.rows()).slice(0, 2).map(r => r.replace(/ Under 1 mi$/, '')),
    ['Harding Memorial', 'Harding Home & Museum'],
  );
  assert.equal(await app.$('#map .marks .far').count(), 14, 'the others are faint');
  await app.tap('#lists');
  await app.choose('courthouse');
  await app.see('#found', /^\d+ courthouses within 50 miles of where you are/);
  await app.tap('#nearoff');
  await app.see('#nearon', 'Show courthouses near me');
});
it('check in looks at both lists, whichever is open, and takes the closest place', async ({
  phone,
}) => {
  // a few steps from Grant's home, which is two streets from the Brown County Courthouse
  const {at} = sites.find(s => s.id === 'oh-grant-boyhood-home').main;
  const p = await phone({
    permissions: ['geolocation'],
    geolocation: {latitude: at[0], longitude: at[1], accuracy: 10},
  });
  const app = await p.open();
  await app.tap('#offer');
  await until(() => setting(app, 'checkIn'), true);
  await app.tap('#menuoff');
  await app.see('#note', "You're at the Grant Boyhood Home. Mark visited");
  await app.tap('#checkin');
  await app.see('#who', 'Grant Boyhood Home');
  await app.see('#say', 'Saved.');
  assert.equal((await app.visit('oh-grant-boyhood-home')).visitedOn, day);
  await app.tap('#x');
  await app.count(0);
  await app.tap('#lists');
  await app.see('#go-presidential', /1 of 18/);
});
it('a place with only a marker says so on its card, and its address can be two streets', async ({
  phone,
}) => {
  const app = await (await phone()).open(true, 'presidential');
  await app.county('oh-b-harrison-birthplace');
  await app.see('#who', 'Benjamin Harrison Birthplace');
  await app.see('#where', 'Symmes Ave & Washington Ave, North Bend');
  await app.see('#history', /^Only a marker is left\./);
  await app.$('#app').selectOption('apple');
  assert.match(await app.$('#go').getAttribute('href'), /daddr=39\.15045%2C-84\.74558$/);
  await app.$('#app').selectOption('google');
  assert.match(await app.$('#go').getAttribute('href'), /destination_place_id=ChIJ4Q-rTrfNQYgR/);
});
it('a custom trip belongs to the list it was made on', async ({phone}) => {
  const p = await phone({userAgent: ANDROID});
  await p.addInitScript(service);
  const app = await p.open(true, 'presidential');
  await app.tap('#plan');
  assert.equal(await app.$('#trips').count(), 0, 'the pre-built ones are about courthouses');
  await app.see('#custom', /^Custom trip\s+Sites along a drive of your own, from A to B$/);
  await app.tap('#custom');
  for (const [side, town] of [
    ['from', 'columbus'],
    ['to', 'cleveland'],
  ]) {
    await app.$(`#${side}town`).fill(town);
    await app.tap(`#${side}townhits li >> nth=0`);
  }
  await app.$('#miles').fill('50');
  await app.see('#look', 'Find sites');
  await app.tap('#look');
  await app.see('#tripsum', /^\d+ stops · /);
  const stops = await app.stops();
  assert.ok(stops.length > 1 && stops.every(s => /^\d+ \S/.test(s)), stops.join());
  for (const s of stops)
    assert.ok(
      sites.some(x => s.endsWith(x.main.name)),
      s,
    );
  await app.see('#nextopen', /^Next stop, 1 of \d+/);
  assert.equal(await app.$('#stops circle').count(), stops.length);
  await app.tap('#keep');
  await app.$('#ownname').fill('Presidents');
  await app.tap('#ownok');
  await app.see('#trip h2', 'Presidents');
  await app.tap('#goback');
  await app.see('#mytrips', /Presidents/);
  await app.tap('#tripoff');
  await app.tap('#lists');
  await app.choose('courthouse');
  await app.tap('#plan');
  assert.equal(await app.$('#mytrips').count(), 0);
  assert.equal(await app.$('#trips li').count(), 6);
});
it('your numbers are about the list that is open', async ({phone}) => {
  const app = await (await phone()).open(true, 'presidential');
  await bring(app, fileOf([...ids.slice(0, 5), '39001']));
  await app.tap('#count button');
  await app.see('#tiles', /^Visited\s+5 of 18\s+13 to go/);
  const bars = (await app.text('#numbers')).replace(/\s+/g, ' ');
  assert.match(
    bars,
    /By president W\. H\. Harrison 1 of 1 Grant 3 of 3 Hayes 1 of 2 Garfield 0 of 3 B\. Harrison 0 of 1/,
  );
  assert.equal(await app.$('#badges').count(), 0);
  await app.$('#numbersoff').tap();
  await app.tap('#lists');
  await app.choose('courthouse');
  await app.tap('#count button');
  await app.see('#tiles', /^Visited\s+1 of 88/);
  assert.equal(await app.$('#badges li').count(), 16);
  await app.$('#numbersoff').tap();
});
it('a backup holds the visits of both lists, and the spreadsheet says which is which', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await bring(app, fileOf(['39001', 'oh-hayes-library', 'oh-taft-home']));
  const file = await app.backup();
  const next = await (await phone()).open(true, 'presidential');
  await next.give('#old', file);
  await next.tap('#ismine');
  await next.see('#told', '3 visits added.');
  await next.tap('#menuoff');
  await next.count(2);
  await next.tap('#csv');
  await until(() => next.page.evaluate(() => self.shared.length), 1);
  const rows = String(await next.shared()).split('\r\n');
  assert.match(rows[1], /^Adams,Adams County Courthouse,Courthouse,/);
  assert.match(rows[2], /^Sandusky,Hayes Library & Museums,Presidential site,/);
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
    await app.tap('#go-presidential');
    const cut = await app.page.evaluate(() => {
      const map = document.querySelector('#map').getBoundingClientRect();
      return [...document.querySelectorAll('#map .mark')].filter(m => {
        const b = m.getBoundingClientRect();
        return b.left < map.left || b.top < map.top || b.right > map.right || b.bottom > map.bottom;
      }).length;
    });
    assert.equal(cut, 0, 'no mark is cut off by the edge of the map');
    await app.county('oh-first-ladies');
    await app.look('with a card');
    await app.tap('#mark');
    await app.see('#say', 'Saved.');
    await app.tap('#x');
    await app.close();
  }
});
it('the start screen also says when the visits could not be read', async ({phone}) => {
  const p = await phone();
  await p.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new Error('made up');
    };
  });
  const app = await p.open(false);
  await app.see('#note', /won't let the app save visits/);
  await app.tap('#lists');
  await app.see('#startwhat', /./);
  await app.see('#note', /won't let the app save visits/);
});
