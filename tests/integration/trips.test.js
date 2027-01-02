// The trip screens, and pre-built trips: the list in driving order and the line on the map.
import assert from 'node:assert/strict';
import {it, loseSignal, pause, site, statehouse, tempFile, until} from './phone.js';
import {readBackup} from '../../app/backup/backup.ts';
const CENTRAL = [
  'Franklin',
  'Madison',
  'Fayette',
  'Ross',
  'Pickaway',
  'Fairfield',
  'Licking',
  'Knox',
  'Richland',
  'Crawford',
  'Marion',
  'Morrow',
  'Delaware',
  'Union',
];
const CODES = [
  '39049',
  '39097',
  '39047',
  '39141',
  '39129',
  '39045',
  '39089',
  '39083',
  '39139',
  '39033',
  '39101',
  '39117',
  '39041',
  '39159',
];
const numbered = names => names.map((n, i) => `${i + 1} ${n}`);
const size = app =>
  app.page.evaluate(
    () =>
      +document
        .querySelector('#map g')
        .getAttribute('transform')
        .match(/scale\((.*)\)/)[1],
  );
const focus = app => app.page.evaluate(() => document.activeElement.id);
const visited = codes =>
  tempFile('visited.json', {visits: codes.map(fips => ({fips, visitedOn: '2026-01-05'}))});
const restore = async (app, codes) => {
  await app.give('#old', visited(codes));
  await app.see('#told', /added/);
};
const here = {permissions: ['geolocation'], geolocation: statehouse};

it('Trips in the menu opens a screen of its own, with the six trips and what each one takes', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.tap('#menuon');
  await app.see('#plan', 'Trips');
  await app.tap('#plan');
  await app.see('#trip h2', 'Trips');
  for (const s of ['#menubox', '#menuon', '#map', '#rows', '#count', '#nearon', '#goback'])
    assert.equal(await app.$(s).count(), 0, `${s} is on another screen`);
  const said = (await app.$('#trips button').allInnerTexts()).map(t =>
    t.replace(/\s+/g, ' ').trim(),
  );
  assert.deepEqual(
    said.map(t => t.match(/^.*?Ohio|^All of Ohio/)[0]),
    [
      'All of Ohio',
      'Central Ohio',
      'Northeast Ohio',
      'Northwest Ohio',
      'Southeast Ohio',
      'Southwest Ohio',
    ],
  );
  assert.match(said[0], /88 stops · 2,1\d\d miles · 46 to 51 hours/);
  assert.match(said[1], /14 stops · 347 miles · 7\.4 to 8\.2 hours/);
  assert.match(said[1], /0 of 14 visited/);
  await app.see('#trip', /Driving time only\. Traffic, stops and breaks aren't included\./);
  await app.see('#trip', /Route data from OpenStreetMap/);
  assert.equal(await focus(app), 'trip');
  assert.equal(await app.page.evaluate(() => scrollY), 0);
  await app.tap('#tripoff');
  assert.equal(await app.$('#trip').count(), 0);
  assert.equal(await app.$('#nearon').isVisible(), true);
  assert.equal((await app.rows()).length, 88);
  assert.equal(await focus(app), 'menuon', 'the focus is not lost');
});
it('a trip opens on a screen of its own: the map at the top, and the way back always in reach', async ({
  phone,
}) => {
  for (const [width, height] of [
    [320, 568],
    [402, 874],
  ]) {
    const app = await (await phone({viewport: {width, height}})).open();
    await app.trip('Central Ohio');
    const box = s => app.$(s).boundingBox();
    const bar = await box('#trip .bar');
    const map = await box('#map');
    assert.equal(bar.y, 0);
    assert.ok(map.y - bar.y - bar.height < 24, `the map is ${map.y - bar.y - bar.height} below`);
    assert.ok(map.y + map.height < height * 0.8);
    for (const s of ['#menuon', '#count', '#nearon', '#q'])
      assert.equal(await app.$(s).isVisible(), false, `${s} is on another screen`);
    // all the way down, the two buttons are where they were
    await app.page.evaluate(() => scrollTo(0, 1e6));
    await until(
      () => app.page.evaluate(() => scrollY),
      y => y > 300,
    );
    assert.equal((await box('#trip .bar')).y, 0);
    await app.look('at the end of a trip');
    await app.tap('#goback');
    await app.see('#trip h2', 'Trips');
    assert.equal(await focus(app), 'trip');
    assert.equal(await app.page.evaluate(() => scrollY), 0, 'from the top');
    await app.$('#trips button').first().tap();
    await app.see('#trip h2', 'All of Ohio');
    await app.page.evaluate(() => scrollTo(0, 1e6));
    await app.tap('#tripoff');
    assert.equal(await app.page.evaluate(() => scrollY), 0);
    assert.equal(await app.$('#trip').count(), 0);
    await app.close();
  }
});
// OpenStreetMap asks for this wherever its data is used: https://www.openstreetmap.org/copyright
it('whose road data it is shows with the map, without scrolling, on every size of phone', async ({
  phone,
}) => {
  for (const [width, height] of [
    [320, 568],
    [390, 664],
    [402, 874],
    [844, 390],
    [1180, 820],
  ]) {
    const app = await (await phone({viewport: {width, height}})).open();
    assert.equal(await app.$('#credit').count(), 0, 'the map of the visits has none of it');
    await app.trip('Central Ohio');
    await app.see('#credit', 'Route data © OpenStreetMap contributors');
    const link = app.$('#credit a[href="https://www.openstreetmap.org/copyright"]');
    const [credit, map] = [await link.boundingBox(), await app.$('#map').boundingBox()];
    const size = `${width} by ${height}`;
    assert.equal(await app.page.evaluate(() => scrollY), 0);
    assert.ok(credit.y >= map.y + map.height, `${size}: it is below the map, not on it`);
    assert.ok(credit.y - map.y - map.height < 16, `${size}: and right below it`);
    assert.ok(
      credit.y + credit.height <= height,
      `${size}: it ends at ${credit.y + credit.height}`,
    );
    await app.see('#trip', /OpenStreetMap, under the Open Database License\./);
    await app.tap('#goback');
    assert.equal(await app.$('#credit').count(), 0, 'there is no map on this screen');
    await app.see('#trip', /OpenStreetMap, under the Open Database License\./);
    await app.close();
  }
});
it('closing the trips brings back the map and the list as they were', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.$('#q').fill('lima');
  await app.tap('#t-todo');
  const was = await app.rows();
  assert.deepEqual(was, ['Allen']);
  await app.trip('Central Ohio');
  assert.deepEqual(await app.stops(), numbered(CENTRAL), 'a trip has a list of its own');
  await app.tap('#t-done');
  await app.see('#none', 'No visits on this trip yet.');
  await app.tap('#goback');
  await app.$('#trips button').first().tap();
  assert.equal((await app.stops()).length, 88, 'and so has the next one');
  await app.tap('#tripoff');
  assert.equal(await app.$('#q').inputValue(), 'lima');
  assert.deepEqual(await app.rows(), was);
});
it('on a wide screen the map is beside the trip, and the lists have the page to themselves', async ({
  phone,
}) => {
  const app = await (await phone({viewport: {width: 1180, height: 820}, isMobile: false})).open();
  const box = s => app.$(s).boundingBox();
  await app.tap('#plan');
  assert.ok((await box('#custom')).width < 720, 'no wider than is easy to read');
  await app.$('#trips button').filter({hasText: 'Central Ohio'}).tap();
  await app.see('#trip h2', 'Central Ohio');
  const [bar, map, next] = [await box('#trip .bar'), await box('#map'), await box('#next')];
  assert.ok(map.y >= bar.y + bar.height && next.y >= bar.y + bar.height);
  assert.ok(map.x + map.width <= next.x, 'side by side');
  assert.ok(map.y + map.height <= 820, 'all of the map is in view');
  await app.page.evaluate(() => scrollTo(0, 400));
  await pause(100);
  assert.equal((await box('#trip .bar')).y, 0);
  assert.equal((await box('#map')).y, map.y, 'and stays there');
  await app.tap('#goback');
  await app.tap('#custom');
  await app.tap('#fromspot');
  const pick = await box('#map');
  assert.ok(pick.y + pick.height <= 820, 'also below the line that says to tap it');
});
it('a trip puts the list in driving order, with numbers and the drive from the stop before', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  assert.deepEqual(await app.stops(), numbered(CENTRAL));
  const rows = await app.rows();
  assert.deepEqual(rows.slice(0, 3), [
    'Franklin Start',
    'Madison 27 mi · 35 min',
    'Fayette 27 mi · 47 min',
  ]);
  assert.equal(await app.$('#q').isVisible(), false);
  assert.equal(await app.$('#near').isVisible(), false);
  await app.see('#tripsum', '14 stops · 347 miles · 7.4 to 8.2 hours');
  await app.see('#trip', /Driving time only\. Traffic, stops and breaks aren't included\./);
  await app.see('#trip', /Route data from OpenStreetMap/);
  assert.equal(
    await app.$('#trip .small a[href*="openstreetmap.org/copyright"]').isVisible(),
    true,
    'the credit can be seen without a tap',
  );
  await app.see('#tripback', 'Then back to Franklin County: 33 miles, about 42 minutes.');
  assert.deepEqual(
    await app
      .$('#tabs')
      .innerText()
      .then(t => t.match(/\d+/g)),
    ['14', '14', '0'],
  );
  await app.tap('#tripoff');
  assert.equal((await app.rows()).length, 88);
  assert.equal(await app.$('#q').isVisible(), true);
  assert.equal(await app.$('#tripback').count(), 0);
  assert.equal(await app.$('#rows .stop').count(), 0);
});
it('the map draws the loop, dims the rest, and goes to the region', async ({phone}) => {
  const app = await (await phone()).open();
  assert.equal(await app.$('#triptrack').count(), 0);
  await app.trip('Central Ohio');
  await until(
    () => size(app),
    k => k > 1.3,
    'closer',
  );
  assert.equal((await app.$('#tripline').getAttribute('d')).match(/[ML]/g).length, 14);
  assert.match(await app.$('#tripline').getAttribute('d'), /Z$/, 'and back again');
  assert.match(await app.color('39095'), /far/);
  assert.doesNotMatch(await app.color('39049'), /far/);
  assert.equal(await app.$('#stops circle').count(), 14);
  assert.equal(await app.$('#stops .next').count(), 1);
  assert.deepEqual(
    (await app.$('#stops text').allTextContents()).map(Number).sort((a, b) => a - b),
    CENTRAL.map((_, i) => i + 1),
  );
  await app.tap('#tripoff');
  await until(() => size(app), 1);
  assert.equal(await app.$('#tripline').count(), 0);
  assert.doesNotMatch(await app.color('39095'), /far/);
});
it('every stop of every trip is in view, and none is behind the zoom buttons', async ({phone}) => {
  for (const viewport of [
    {width: 390, height: 760},
    {width: 320, height: 568},
    {width: 1280, height: 800},
  ]) {
    const app = await (await phone({viewport})).open();
    const hidden = () =>
      app.page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        const map = box('#map');
        const zoom = box('.zoom');
        return [...document.querySelectorAll('#stops circle')]
          .map(c => c.getBoundingClientRect())
          .filter(
            b =>
              b.left < map.left ||
              b.right > map.right ||
              b.top < map.top ||
              b.bottom > map.bottom ||
              (b.right > zoom.left && b.bottom > zoom.top && b.left < zoom.right),
          ).length;
      });
    await app.tap('#plan');
    for (let i = 0; i < 6; i++) {
      const b = app.$('#trips button').nth(i);
      const name = await b.locator('b').innerText();
      await b.tap();
      await until(
        () => app.$('#stops circle').count(),
        n => n > 0,
      );
      assert.equal(await hidden(), 0, `${name} at ${viewport.width}`);
      await app.tap('#goback');
    }
  }
});
it('on a trip the names stand clear of the numbers, and the names of other counties are faint', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await app.tap('#zin');
  await until(() => app.$('#names').isVisible(), true);
  const {gaps, faint, plain} = await app.page.evaluate(codes => {
    const u = document.querySelector('#map g').getScreenCTM().a;
    const names = [...document.querySelectorAll('#names text')];
    const places = [...document.querySelectorAll('.co')].map(c => c.dataset.f);
    const on = names.filter((t, i) => codes.includes(places[i]));
    // all in the order of the counties
    const stops = [...document.querySelectorAll('#stops circle')];
    return {
      gaps: on.map((t, i) => Math.round((stops[i].getAttribute('cy') - t.getAttribute('y')) * u)),
      faint: names.filter(t => getComputedStyle(t).opacity === '0.5').length,
      plain: on.filter(t => getComputedStyle(t).opacity === '1').length,
    };
  }, CODES);
  assert.deepEqual(gaps, Array(14).fill(18), 'from the middle of the number, which reaches 9 up');
  assert.deepEqual([faint, plain], [74, 14]);
  await app.tap('#tripoff');
  assert.equal(
    await app.page.evaluate(
      () =>
        [...document.querySelectorAll('#names text')].filter(
          t => getComputedStyle(t).opacity !== '1',
        ).length,
    ),
    0,
  );
});
it('the next stop is the first one not visited, and marking it moves on', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await app.see('#next', /Next stop, 1 of 14\s+Franklin County, Columbus\s+Your first stop/);
  assert.match(await app.$('#nextopen + a').getAttribute('href'), /373%20S%20High|Columbus/);
  await app.tap('#nextopen');
  await app.see('#card h2', /Franklin/);
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  await app.tap('#x');
  await app.see(
    '#next',
    /Next stop, 2 of 14\s+Madison County, London\s+27 miles from Franklin, about 35 minutes/,
  );
  assert.match(
    await app.$('#nextopen + a').getAttribute('href'),
    /London/,
    'directions go to the stop that is next',
  );
  await app.see('#tripdone', '1 of 14 visited');
  assert.match(await app.color('39049'), /lit/);
  assert.deepEqual(
    await app
      .$('#tabs')
      .innerText()
      .then(t => t.match(/\d+/g)),
    ['14', '13', '1'],
  );
  await app.see('#tripsum', /^14 stops · 347 miles/, 'visited stops stay in the trip');
  await app.tap('#t-todo');
  assert.equal((await app.stops())[0], '2 Madison', 'stops keep their numbers');
  assert.equal(await app.$('#tripback').count(), 0);
  await app.tap('#t-done');
  assert.deepEqual(await app.stops(), ['1 Franklin']);
});
it('the next stops open together in the maps app that was picked, without the visited ones', async ({
  phone,
}) => {
  const p = await phone();
  const app = await p.open();
  await app.trip('Central Ohio');
  const names = (await app.stops()).map(t => t.replace(/^\d+ /, ''));
  const towns = async () =>
    decodeURIComponent(await app.$('#nextstops').getAttribute('href')).match(/[^,=|]+, OH \d{5}/g);
  await app.see('#nextstops', 'Next 10 stops in Apple Maps');
  assert.equal(await app.$('#nextstops').getAttribute('target'), '_blank');
  // a real tap, which is remembered here in place of leaving the app
  await app.page.evaluate(() =>
    addEventListener(
      'click',
      e => {
        const link = e.target.closest('a[href]');
        if (!link) return;
        e.preventDefault();
        self.opened = link.href;
      },
      true,
    ),
  );
  await app.tap('#nextstops');
  assert.equal(
    await app.page.evaluate(() => self.opened),
    await app.$('#nextstops').getAttribute('href'),
  );
  const ten = await towns();
  assert.equal(ten.length, 10);
  // one is visited
  await app.tap('#nextopen');
  await app.tap('#mark');
  await app.tap('#x');
  await app.see('#next', /Next stop, 2 of 14/);
  const after = await towns();
  assert.equal(after.length, 10);
  assert.ok(!after.some(t => t === ten.find(x => /Columbus/.test(x))), `${names[0]} is behind you`);
  // another app, and one that takes one place at a time
  await app.tap('#tripoff');
  for (const [maps, words] of [
    ['google', 'Next 10 stops in Google Maps'],
    ['waze', ''],
  ]) {
    await app.tap('#menuon');
    await app.$('#app2').selectOption(maps);
    await app.tap('#menuoff');
    await app.trip('Central Ohio');
    await app.$('#next a').first().waitFor();
    if (words) await app.see('#nextstops', words);
    else assert.equal(await app.$('#nextstops').count(), 0);
    await app.tap('#tripoff');
  }
});
it('when every stop is visited the trip says so', async ({phone}) => {
  const app = await (await phone()).open();
  await restore(app, CODES);
  await app.trip('Central Ohio');
  await app.see('#next', /^You've visited every stop on this trip\./);
  await app.see('#tripdone', '14 of 14 visited');
  await app.tap('#t-todo');
  await app.see('#none', 'Every stop on this trip is visited.');
  assert.equal(await app.$('#stops .next').count(), 0);
});
it('a trip can start at any stop, and is the same loop', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  assert.deepEqual(
    (await app.$('#startat option').evaluateAll(o => o.map(x => x.value))).sort(),
    [...CODES].sort(),
    'only its own stops',
  );
  await app.$('#startat').selectOption('39141');
  assert.deepEqual(await app.stops(), numbered([...CENTRAL.slice(3), ...CENTRAL.slice(0, 3)]));
  await app.see('#tripsum', '14 stops · 347 miles · 7.4 to 8.2 hours');
  await app.see('#next', /Ross County, Chillicothe\s+Your first stop/);
  await app.see('#tripback', /^Then back to Ross County: 31 miles, about 36 minutes\.$/);
});
it('it can start at the stop closest to you, and says so when the phone will not tell', async ({
  phone,
}) => {
  const p = await phone(here);
  const app = await p.open();
  await app.trip('All of Ohio');
  await app.$('#startat').selectOption('39095');
  assert.equal((await app.stops())[0], '1 Lucas');
  await app.tap('#closest');
  await until(async () => (await app.stops())[0], '1 Franklin');
  assert.equal(await app.$('#startat').inputValue(), '39049');
  const no = await (
    await phone({}, () => {
      Object.defineProperty(navigator, 'standalone', {value: true});
      navigator.geolocation.getCurrentPosition = (a, b) => setTimeout(() => b({code: 1}), 30);
    })
  ).open();
  await no.trip('Central Ohio');
  await no.tap('#closest');
  await no.see('#triphint', /didn't allow it.*pick a stop/i);
  assert.equal((await no.stops())[0], '1 Franklin');
  await no.$('#startat').selectOption('39141');
  await no.see('#triphint', '', 'the problem is over');
  await no.$('#startat').selectOption('39049');
  await until(async () => (await no.stops())[0], '1 Franklin');
  await no.see('#triphint', '', 'and stays over');
});
it('a slow answer about where you are never undoes what was chosen in the meantime', async ({
  phone,
}) => {
  const slow = () => {
    Object.defineProperty(navigator, 'standalone', {value: true});
    self.asked = 0;
    navigator.geolocation.getCurrentPosition = ok => {
      self.asked++;
      self.answer = (lat, lng) => ok({coords: {latitude: lat, longitude: lng}});
    };
  };
  const app = await (await phone({}, slow)).open();
  const start = () => app.$('#startat').inputValue();
  const answer = () =>
    app.page.evaluate(() => {
      self.answer(40.3, -83.07);
      return new Promise(ok => setTimeout(ok, 50));
    });
  await app.trip('Central Ohio');
  await app.page.evaluate(() => {
    const b = document.querySelector('#closest');
    b.click();
    b.click();
  });
  await app.see('#closest', 'Finding you…');
  assert.equal(await app.page.evaluate(() => self.asked), 1);
  await answer();
  assert.equal(await start(), '39041', 'Delaware');
  await app.tap('#closest');
  await app.$('#startat').selectOption('39141');
  await answer();
  assert.equal(await start(), '39141', 'the stop that was picked stays');
  await app.see('#closest', 'Closest to me');
  await app.tap('#closest');
  await app.tap('#goback');
  await app.$('#trips button').first().tap();
  await app.see('#trip h2', 'All of Ohio');
  await answer();
  assert.equal(await start(), '39049', 'it was asked for another trip');
  await app.tap('#goback');
  await app.$('#trips button').filter({hasText: 'Central'}).tap();
  await app.see('#closest', 'Closest to me');
  await app.tap('#closest');
  await app.tap('#goback');
  await app.$('#trips button').filter({hasText: 'Central'}).tap();
  await answer();
  assert.equal(await start(), '39049', 'the same trip, but opened again since');
  await app.see('#closest', 'Closest to me');
});
it('a trip and near me take turns', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.trip('Central Ohio');
  assert.equal(await app.$('#nearin').count(), 0);
  assert.equal(await app.$('#reachline').count(), 0);
  await app.tap('#tripoff');
  await app.see('#found', /^17/, 'near me is on again');
  assert.equal(await app.$('#tripline').count(), 0);
  assert.match((await app.rows())[0], /^Franklin Under 1 mi/);
});
it('the trip is still there after closing the app, with no signal, and nothing scrolls by itself', async ({
  phone,
}) => {
  const p = await phone();
  let app = await p.open();
  await app.page.evaluate(() => navigator.serviceWorker.ready);
  await until(
    () => app.page.evaluate(() => !!navigator.serviceWorker.controller),
    true,
    'the offline copy is in use',
  );
  await app.trip('Southeast Ohio');
  await app.$('#startat').selectOption('39053');
  const stops = await app.stops();
  await until(async () => (await app.stored('settings')).find(s => s.id === 'trip')?.value, {
    id: 'oh-loop-southeast',
    from: '39053',
  });
  await app.close();
  loseSignal();
  app = await p.open();
  await app.see('#trip h2', 'Southeast Ohio');
  assert.deepEqual(await app.stops(), stops);
  assert.equal(await app.page.evaluate(() => scrollY), 0);
  assert.notEqual(await focus(app), 'trip');
  await until(
    () => size(app),
    k => k > 1.3,
    'the map is where it was',
  );
  await app.tap('#tripoff');
  await until(async () => (await app.stored('settings')).find(s => s.id === 'trip')?.value, null);
  await app.close();
  app = await p.open();
  assert.equal(await app.$('#trip').count(), 0);
});
it('About this trip answers the questions people may have', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('All of Ohio');
  await app.see('#tripdays', /^About 8 days/);
  assert.equal(await app.$('#about li').first().isVisible(), false);
  await app.tap('#about summary');
  await app.see('#about', /doesn't follow the roads/);
  await app.see('#about', /December 2026/);
  await app.see('#about', /ServeOhio/);
});
it('a backup is the same with a trip open or closed', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  const inside = async () => {
    await app.backup();
    const b = await app.shared();
    const {data} = readBackup(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    return JSON.stringify({...data, madeAt: ''});
  };
  const before = await inside();
  await app.trip('Central Ohio');
  const after = await inside();
  assert.equal(after, before);
  assert.match(after, /"trips":\[\]/, 'only saved ones are in it');
  assert.doesNotMatch(after, /loop/i);
});
it('if the trips do not load, everything else still works, custom trips too', async ({phone}) => {
  site.edit = (name, bytes) => (name === 'trips.json' ? 'not a list' : bytes);
  const app = await (await phone()).open();
  await app.tap('#plan');
  await app.see('#custom', /^Custom trip/);
  assert.equal(await app.$('#trips').count(), 0);
  await app.tap('#custom');
  await app.see('#trip h2', 'Custom trip');
  await app.tap('#tripoff');
  await app.mark('39049');
  await app.count(1);
  assert.equal((await app.rows()).length, 88);
});
it('it fits a small phone, in dark mode too, and everything to tap is big enough', async ({
  phone,
}) => {
  for (const o of [
    {viewport: {width: 320, height: 568}},
    {viewport: {width: 390, height: 760}, colorScheme: 'dark'},
  ]) {
    const app = await (await phone(o)).open();
    const wide = () => app.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const small = () =>
      app.page.evaluate(() =>
        [...document.querySelectorAll('#trip button, #trip select, #trip summary, #trip a.go')]
          .filter(b => b.getBoundingClientRect().height < 43.5)
          .map(b => b.id || b.textContent),
      );
    await app.tap('#plan');
    assert.equal(await wide(), 0);
    assert.deepEqual(await small(), []);
    await app.$('#trips button').first().tap();
    await app.see('#trip h2', 'All of Ohio');
    assert.equal(await wide(), 0);
    assert.deepEqual(await small(), []);
    assert.equal((await app.stops()).length, 88);
  }
});
