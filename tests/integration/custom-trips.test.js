// Custom trips: a start, an end, the road between them, the courthouses along it, and the trip
// through those.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chart} from '../../app/mapView.ts';
import {AROUND} from '../../app/ohio.ts';
import {it, loseSignal, pause, statehouse, tempFile, until} from './phone.js';
import {readBackup} from '../../app/backup.ts';

// In place of the route service: a straight road through the places it is asked for, in their
// order, or how long the drive is between every two of them. It keeps what it was asked, and a
// test can make it fail or wait. roadGood: how many answers come before that
const service = () => {
  self.asked = [];
  const real = self.fetch;
  self.fetch = async (url, o) => {
    if (!String(url).includes('project-osrm')) return real(url, o);
    self.asked.push(String(url));
    if (self.roadWaits) await new Promise(ok => (self.roadGo = ok));
    const fails = self.roadGood-- > 0 ? '' : self.roadFails;
    if (fails === 'offline') throw new TypeError('Load failed');
    if (fails) return new Response('no', {status: fails});
    const places = String(url)
      .match(/driving\/([^?]+)/)[1]
      .split(';')
      .map(p => p.split(',').map(Number));
    const meters = ([x1, y1], [x2, y2]) =>
      Math.hypot((x2 - x1) * 53, (y2 - y1) * 69) * 1.1 * 1609.344;
    if (String(url).includes('/table/v1/'))
      return Response.json({
        code: 'Ok',
        durations: places.map(a => places.map(b => meters(a, b) / 20)),
      });
    const legs = places.slice(1).map((p, i) => {
      const distance = meters(places[i], p);
      return {distance, duration: distance / 20};
    });
    const sum = what => legs.reduce((t, l) => t + l[what], 0);
    const coordinates = places.slice(1).flatMap((b, i) => {
      const a = places[i];
      return Array.from({length: 50}, (_, k) => [0, 1].map(j => a[j] + ((b[j] - a[j]) * k) / 50));
    });
    return Response.json({
      code: 'Ok',
      routes: [
        {
          legs,
          distance: sum('distance'),
          duration: sum('duration'),
          geometry: {type: 'LineString', coordinates: [...coordinates, places.at(-1)]},
        },
      ],
    });
  };
};
const appFile = f => JSON.parse(fs.readFileSync(new URL(`../../app/${f}`, import.meta.url)));
const [towns, courthouses] = ['towns.json', 'courthouses.json'].map(appFile);
const counties = appFile('counties.json');
const ohio = chart(
  counties.map(c => ({
    ...c,
    main: {at: [0, 0]},
  })),
);
const focus = app => app.page.evaluate(() => document.activeElement.id);
const wait = (app, on) =>
  app.page.evaluate(on => {
    self.roadWaits = on;
  }, on);
const go = app => app.page.evaluate(() => self.roadGo());
const town = name => towns.find(t => t[0] === name).slice(1);
const courthouse = fips => courthouses.find(c => c.fips === fips).main.at;
const here = {permissions: ['geolocation'], geolocation: statehouse};
async function start(phone, options) {
  const p = await phone(options);
  await p.addInitScript(service);
  return {p, app: await p.open()};
}
const asked = app => app.page.evaluate(() => self.asked);
const plan = async app => {
  await app.tap('#plan');
  await app.tap('#custom');
  await app.see('#trip h2', 'Custom trip');
};
async function pick(app, side, town) {
  await app.$(`#${side}town`).fill(town);
  await app.tap(`#${side}townhits li >> nth=0`);
}
async function fillIn(app, from = 'columbus', to = 'cleveland') {
  await plan(app);
  await pick(app, 'from', from);
  await pick(app, 'to', to);
}
const found = app => app.see('#tripsum', / stops? · /);
async function make(app, ...a) {
  await fillIn(app, ...a);
  await app.tap('#look');
  await found(app);
}
const visited = codes =>
  tempFile('visited.json', {visits: codes.map(fips => ({fips, visitedOn: '2026-01-05'}))});
const restore = async (app, codes) => {
  await app.give('#old', visited(codes));
  await app.see('#told', /added/);
  await app.tap('#menuoff');
};
const marks = app => app.$('#ends text').allTextContents();
const line = app => app.$('#tripline').getAttribute('d');
const LAKE = ['Franklin', 'Knox', 'Richland', 'Ashland', 'Medina', 'Cuyahoga'];
const names = async app => (await app.rows()).map(r => r.replace(/ (Mile|Start|\d).*$/, ''));

it('one tap on Find courthouses goes straight to the trip on the map, not saved yet', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await plan(app);
  await app.see('#lack', "Choose where you start and where you're going.");
  assert.equal(await app.$('#look').isDisabled(), true);
  await app.$('#look').dispatchEvent('click');
  for (const s of ['#map', '#rows'])
    assert.equal(await app.$(s).count(), 0, `the form has the screen to itself, without ${s}`);
  await pick(app, 'from', 'columbus');
  await app.see('#lack', "Choose where you're going.");
  await pick(app, 'to', 'cleveland');
  assert.equal(await app.$('#lack').isVisible(), false);
  await app.see('#route', /Your start, your end and the stops are sent to a free route service/);
  await app.see('#route', /OpenStreetMap.*Report a map error/);
  await app.see('#look', 'Find courthouses');
  assert.deepEqual(await asked(app), [], 'nothing has been sent');
  await app.page.evaluate(() => scrollTo(0, 1e6));
  await app.tap('#look');
  await app.see('#trip h2', 'Columbus to Cleveland');
  await app.see('#unsaved', 'Not saved yet');
  assert.equal(await app.page.evaluate(() => scrollY), 0, 'the map is in view');
  assert.equal(await focus(app), 'trip');
  assert.ok(await line(app), 'the road is on the map');
  assert.deepEqual(await marks(app), ['A', 'B']);
  const [first, second, third, ...more] = await asked(app);
  const through = ['Columbus', 'Cleveland'].map(town).map(([lat, lng]) => `${lng},${lat}`);
  assert.equal(
    first,
    `https://router.project-osrm.org/route/v1/driving/${through.join(';')}?overview=full&geometries=geojson&continue_straight=false&skip_waypoints=true`,
  );
  assert.match(second, /\/table\/v1\/driving\/.*\?annotations=duration&skip_waypoints=true$/);
  assert.equal(second.split(';').length, 8, 'the start, six courthouses and the end');
  // the drive through them, in the order they have on the screen
  const at = (await app.stops()).map(s => counties.find(c => c.county === s.replace(/^\d+ /, '')));
  const stops = at.map(c => courthouse(c.fips).map(n => +n.toFixed(4)));
  assert.equal(
    third,
    `https://router.project-osrm.org/route/v1/driving/${[through[0], ...stops.map(([lat, lng]) => `${lng},${lat}`), through[1]].join(';')}?overview=full&geometries=geojson&continue_straight=false&skip_waypoints=true`,
  );
  assert.deepEqual(more, []);
});
it('whose road data it is shows with the map when a road is drawn on it', async ({phone}) => {
  const {app} = await start(phone);
  const credit = 'Route data © OpenStreetMap contributors';
  await plan(app);
  await app.see('#route', /OpenStreetMap, under the Open Database License\./);
  await app.tap('#fromspot');
  await app.$('#map').waitFor();
  assert.equal(await app.$('#credit').count(), 0, 'no road yet, so none of their data');
  await app.tap('#fromspot');
  await make(app);
  await app.see('#credit', credit);
  const {y, height} = await app.$('#credit').boundingBox();
  assert.ok(y + height <= app.page.viewportSize().height, 'without scrolling');
  await app.see('#trip', /OpenStreetMap, under the Open Database License\./);
  await app.tap('#reroute');
  await app.see('#trip h2', 'Custom trip');
  await app.tap('#tospot');
  await app.$('#map').waitFor();
  assert.equal(await app.$('#tripline').count(), 0, 'only the ends are on the map now');
  assert.equal(await app.$('#credit').count(), 0);
});
it('the distance and the switch change what is found, without asking again', async ({phone}) => {
  const {app} = await start(phone);
  await restore(app, ['39139', '39005']);
  await make(app);
  await app.tap('#reroute');
  await app.see('#roadline', /^1\d\d miles, \d h \d+ min if you drive straight there\.$/);
  await app.see('#wayfound', '6 courthouses within 10 miles of this road, 4 not visited.');
  await app.tap('#unseen');
  await app.see(
    '#wayfound',
    '4 courthouses within 10 miles of this road that you have left to visit.',
  );
  await app.$('#slide').fill('50');
  await app.see('#wayfound', /^[2-4]\d courthouses within 50 miles/);
  await app.$('#miles').fill('400');
  await app.$('#miles').blur();
  assert.equal(await app.$('#miles').inputValue(), '50');
  await app.tap('#unseen');
  assert.equal((await asked(app)).length, 3, 'only what the trip took');
});
it('without a courthouse close enough it says so, and a longer distance only needs the drive', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await fillIn(app);
  await app.$('#miles').fill('1');
  await app.$('#miles').blur();
  await app.tap('#look');
  await app.see('#wayfound', /^No courthouses within 1 mile of this road\. Try a longer distance/);
  await app.see('#trip h2', 'Custom trip');
  assert.equal(await app.$('#look').isDisabled(), true, 'there is no trip to make');
  assert.equal((await asked(app)).length, 1);
  await app.$('#miles').fill('10');
  await app.$('#miles').blur();
  await app.see('#wayfound', /^6 courthouses/);
  await app.tap('#look');
  await found(app);
  assert.equal((await asked(app)).length, 3);
});
it('the ones that are left out are not on the trip either', async ({phone}) => {
  const {app} = await start(phone);
  await restore(app, ['39139', '39005']);
  await fillIn(app);
  await app.tap('#unseen');
  await app.tap('#look');
  await app.see('#tripsum', /^4 stops/);
  assert.deepEqual(await app.stops(), ['1 Franklin', '2 Knox', '3 Medina', '4 Cuyahoga']);
});
it('the trip runs one way, and is like any other trip', async ({phone}) => {
  const {app} = await start(phone);
  await restore(app, ['39049']);
  await make(app);
  await app.see('#tripsum', /^6 stops · 1\d\d miles · about \d h( \d+ min)?$/);
  assert.deepEqual(
    await app.stops(),
    LAKE.map((n, i) => `${i + 1} ${n}`),
  );
  assert.match((await app.rows())[0], /^Franklin \d mi · \d+ min$/, 'the drive to the first one');
  await app.see('#tripback', /^Then on to Cleveland: \d+ miles, about \d+ minutes\.$/);
  await app.see('#tripdone', '1 of 6 visited');
  await app.see(
    '#nextopen',
    /Next stop, 2 of 6\s+Knox County, Mount Vernon\s+\d+ miles from Franklin/,
  );
  assert.doesNotMatch(await line(app), /Z/, 'it does not lead back');
  assert.equal(await app.$('#stops circle').count(), 6);
  assert.match(await app.color('39001'), /far/);
  assert.doesNotMatch(await app.color('39083'), /far/);
  assert.equal(await app.$('#startat').count(), 0, 'it starts where it starts');
  await app.see('#trip', /Driving time only\./);
  await app.see('#trip', /Report a map error/);
  await app.tap('#about summary');
  await app.see('#about', /follows the roads/);
  assert.doesNotMatch(await app.text('#about'), /loop|ServeOhio/);
  await app.mark('39083');
  await app.see('#nextopen', /Next stop, 3 of 6/);
  await app.tap('#t-todo');
  assert.deepEqual(await app.stops(), ['3 Richland', '4 Ashland', '5 Medina', '6 Cuyahoga']);
});
it('the stops are in the best order, not the one along the road, and it says what they add', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await fillIn(app, 'toledo', 'marion');
  await app.$('#miles').fill('20');
  await app.$('#miles').blur();
  await app.tap('#look');
  await found(app);
  // along the road Hancock is before Seneca, and Marion before Morrow, which zigzags
  const best = ['Lucas', 'Wood', 'Sandusky', 'Seneca', 'Hancock', 'Wyandot', 'Crawford'];
  const stops = [...best, 'Morrow', 'Marion'].map((n, i) => `${i + 1} ${n}`);
  assert.deepEqual(await app.stops(), stops);
  const miles = async s => +(await app.text(s)).match(/(\d+) miles/)[1];
  const all = await miles('#tripsum');
  await app.see('#added', /^The stops add \d+ miles and about .* to driving straight there\.$/);
  const added = await miles('#added');
  await app.tap('#reroute');
  assert.ok(Math.abs((await miles('#roadline')) + added - all) <= 1, 'the numbers add up');
  await app.tap('#look');
  await app.tap('#keep');
  await app.tap('#ownok');
  await app.see('#tripsaid', /^Saved\./);
  assert.deepEqual(await app.stops(), stops);
});
it('a trip with a lot of stops comes just as well, each of them once', async ({phone}) => {
  const {app} = await start(phone);
  await fillIn(app, 'toledo', 'marion');
  await app.$('#miles').fill('50');
  await app.$('#miles').blur();
  await app.tap('#look');
  await found(app);
  const stops = (await app.stops()).map(s => s.replace(/^\d+ /, ''));
  assert.ok(stops.length > 20, `${stops.length} stops`);
  assert.equal(new Set(stops).size, stops.length);
  const [, times, drive] = await asked(app);
  const places = url => url.match(/driving\/([^?]+)/)[1].split(';');
  assert.deepEqual(places(drive).toSorted(), places(times).toSorted(), 'the same places');
  assert.deepEqual(
    [places(drive)[0], places(drive).at(-1)],
    [places(times)[0], places(times).at(-1)],
  );
});
it('back goes to the form as it was, and the same trip comes back without asking', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await make(app);
  const [stops, road] = [await app.stops(), await line(app)];
  await app.tap('#goback');
  await app.see('#trip h2', 'Custom trip');
  assert.equal(await app.$('#totown').inputValue(), 'Cleveland');
  await app.tap('#look');
  await app.see('#trip h2', 'Columbus to Cleveland');
  assert.deepEqual([await app.stops(), await line(app)], [stops, road]);
  assert.equal((await asked(app)).length, 3);
  await app.tap('#goback');
  await app.$('#miles').fill('25');
  await app.$('#miles').blur();
  await app.tap('#look');
  await until(
    async () => (await app.stops()).length,
    n => n > stops.length,
  );
  assert.equal((await asked(app)).length, 5, 'only about the drive through the other stops');
  await app.tap('#goback');
  await app.tap('#goback');
  await app.see('#trip h2', 'Trips');
  await app.tap('#lastcustom');
  await app.tap('#goback');
  await app.see('#trip h2', 'Trips', 'where it was opened');
});
it('it is there after closing the app with no signal, until it is saved or another one is made', async ({
  phone,
}) => {
  const {p, app: first} = await start(phone);
  let app = first;
  await app.page.evaluate(() => navigator.serviceWorker.ready);
  await until(() => app.page.evaluate(() => !!navigator.serviceWorker.controller), true);
  await make(app);
  const [stops, road] = [await app.stops(), await line(app)];
  await app.close();
  loseSignal();
  app = await p.open();
  await app.see('#trip h2', 'Columbus to Cleveland');
  assert.deepEqual([await app.stops(), await line(app)], [stops, road]);
  await app.tap('#goback');
  await app.see('#lastcustom', /^Columbus to Cleveland\s.*0 of 6 visited\s+Not saved yet\s/s);
  await app.tap('#lastcustom');
  await app.tap('#keep');
  assert.match(await app.$('#ownname').inputValue(), /^Columbus to Cleveland, [A-Z][a-z]+ \d{4}$/);
  await app.$('#ownname').fill('To the lake');
  await app.tap('#ownok');
  await app.see('#trip h2', 'To the lake');
  assert.deepEqual([await app.stops(), await line(app)], [stops, road]);
  await app.see('#tripdone', '0 of 6 visited');
  assert.equal(await app.$('#reroute').count(), 0);
  await app.tap('#goback');
  assert.equal(await app.$('#lastcustom').count(), 0, 'it has its own place now');
  await app.see('#mytrips', /To the lake\s+0 of 6 visited\s+Next stop: Franklin County, Columbus/);
  await app.close();
  app = await p.open();
  await app.tap('#plan');
  await app.$('#mytrips li > button').tap();
  assert.deepEqual([await app.stops(), await line(app)], [stops, road]);
});
// a trip that was saved with its stops in another order, as versions before 1.7.2 could do
const mixUp = app =>
  app.page.evaluate(
    () =>
      new Promise(ok => {
        const r = indexedDB.open('courthouses');
        r.onsuccess = () => {
          const t = r.result.transaction('settings', 'readwrite');
          const rows = t.objectStore('settings');
          rows.getAll().onsuccess = e => {
            const {id, value} = e.target.result.find(s => s.id.startsWith('t-'));
            const [a, b, c, d, ...rest] = value.stops;
            const stops = [a, d, c, b, ...rest].map(([stop]) => [stop, 60, 80]);
            rows.put({id, value: {...value, stops, way: {...value.way, first: [3, 5]}}});
          };
          t.oncomplete = () => {
            r.result.close();
            ok();
          };
        };
      }),
  );
it('Recalculate puts the stops of a saved trip in the best order, and the rest of it stays', async ({
  phone,
}) => {
  const {p, app: before} = await start(phone);
  await make(before);
  const [best, road] = [await before.stops(), await line(before)];
  await before.tap('#keep');
  await before.$('#ownname').fill('To the lake');
  await before.tap('#ownok');
  await before.see('#trip h2', 'To the lake');
  await mixUp(before);
  await before.close();
  let app = await p.open();
  await app.see('#trip h2', 'To the lake');
  assert.notDeepEqual(await app.stops(), best);
  await app.see('#tripsum', '6 stops · 363 miles · about 8 h 5 min');
  await app.see(
    '#trip',
    /Recalculate sends your start, your end and the stops to the route service/,
  );
  assert.deepEqual(await asked(app), [], 'nothing has been sent');
  await app.tap('#redo');
  const said = await app.see(
    '#tripsaid',
    /^Recalculated: 1\d\d miles, about \d h \d+ min\. It was /,
  );
  assert.match(said, /It was 363 miles, about 8 h 5 min\.$/);
  assert.deepEqual(await app.stops(), best);
  assert.equal(await line(app), road);
  assert.equal(await focus(app), 'redo');
  await app.see('#trip h2', 'To the lake');
  await app.see('#tripdone', '0 of 6 visited');
  assert.deepEqual(
    (await asked(app)).map(url => url.match(/org\/(\w+)/)[1]),
    ['table', 'route'],
  );
  // once more, and there is nothing better
  await app.tap('#redo');
  await app.see('#tripsaid', /^This is still the best order: 1\d\d miles, about \d h/);
  assert.equal((await asked(app)).length, 2);
  await app.close();
  app = await p.open();
  await app.see('#trip h2', 'To the lake');
  assert.deepEqual([await app.stops(), await line(app)], [best, road], 'it is on the phone');
});
it('a trip that cannot be recalculated stays as it was, and says why', async ({phone}) => {
  const {app} = await start(phone);
  await make(app);
  await app.tap('#keep');
  await app.tap('#ownok');
  await app.see('#tripsaid', /^Saved\./);
  await mixUp(app);
  await app.page.reload();
  await app.see('#trip h2', /^Columbus to Cleveland, /);
  const was = await app.stops();
  await app.page.evaluate(() => {
    self.roadFails = 'offline';
  });
  await app.tap('#redo');
  await app.see('#tripsaid', /^Couldn't reach the route service\./);
  assert.deepEqual(await app.stops(), was);
  await app.page.evaluate(() => {
    self.roadFails = '';
    self.roadWaits = true;
  });
  await app.tap('#redo');
  await app.see('#redo', 'Working out the drive…');
  assert.equal(await app.$('#redo').isDisabled(), true);
  await app.see('#tripsaid', '');
  await until(async () => (await asked(app)).length, 2);
  // closed before the answer: it is left alone, without a word
  await app.tap('#goback');
  await go(app);
  await pause(300);
  await app.see('#tripsaid', '');
  assert.equal((await asked(app)).length, 2);
  await app.$('#mytrips li > button').first().tap();
  await app.see('#redo', 'Recalculate');
  assert.deepEqual(await app.stops(), was);
  // a loop that comes with the app has no start and end of its own
  await app.trip('Central Ohio');
  await app.tap('#keep');
  await app.tap('#ownok');
  await app.see('#tripsaid', /^Saved\./);
  assert.equal(await app.$('#redo').count(), 0);
});
const onPhone = async (app, name) => (await app.stored('settings')).find(s => s.id === name)?.value;
const EMPTY = {from: null, to: null, miles: 10, unseen: false, road: null};
const isEmpty = async app => {
  for (const side of ['from', 'to']) await until(() => app.$(`#${side}town`).inputValue(), '');
  assert.equal(await app.$('#miles').inputValue(), '10');
  assert.equal(await app.$('#unseen').isChecked(), false);
  await app.see('#lack', "Choose where you start and where you're going.");
  assert.equal(await app.$('#wayfound').count(), 0);
};
it('a trip that is made says it is not saved yet, with Save in view, until it is', async ({
  phone,
}) => {
  const {app} = await start(phone, {viewport: {width: 402, height: 874}});
  await make(app);
  await until(() => app.page.evaluate(() => scrollY), 0, 'the map is in view');
  await app.see('#unsaved', 'Not saved yet');
  const {y: next} = await app.$('#next').boundingBox();
  for (const s of ['#unsaved', '#keep', '#reroute']) {
    const {y, height} = await app.$(s).boundingBox();
    assert.ok(y + height <= next, `${s} is above the next stop`);
  }
  await app.tap('#keep');
  await app.tap('#ownok');
  await app.see('#tripsaid', /^Saved\./);
  assert.equal(await app.$('#unsaved').count(), 0);
});
it('Clear empties a custom trip and forgets it on the phone, with the trip that was not saved', async ({
  phone,
}) => {
  const {p, app: first} = await start(phone);
  let app = first;
  await plan(app);
  assert.equal(await app.$('#clear').getAttribute('aria-disabled'), 'true', 'nothing to clear yet');
  await app.tap('#goback');
  await make(app);
  await app.tap('#reroute');
  await app.$('#miles').fill('25');
  await app.$('#miles').blur();
  await app.tap('#unseen');
  assert.equal(await app.$('#clear').getAttribute('aria-disabled'), 'false');
  await app.tap('#clear');
  await isEmpty(app);
  assert.equal(await focus(app), 'clear', 'the keyboard stays where it was');
  assert.equal(await app.$('#clear').getAttribute('aria-disabled'), 'true');
  await until(() => onPhone(app, 'route'), EMPTY);
  await until(() => onPhone(app, 'custom'), null);
  await app.close();
  app = await p.open();
  await plan(app);
  await isEmpty(app);
  await app.tap('#goback');
  assert.equal(await app.$('#lastcustom').count(), 0);
});
it('what was still being looked up when it was cleared does not fill it in again', async ({
  phone,
}) => {
  const {app} = await start(phone, here);
  await plan(app);
  await app.page.evaluate(() => {
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, ...more) =>
      real(spot => (self.answer = () => ok(spot)), ...more);
  });
  await pick(app, 'to', 'cleveland');
  await app.tap('#fromme');
  await until(() => app.page.evaluate(() => !!self.answer), true);
  await app.tap('#clear');
  await app.page.evaluate(() => self.answer());
  await pause(200);
  await isEmpty(app);
  await app.see('#fromme', 'Use my location', 'and it can be asked again');

  await pick(app, 'from', 'columbus');
  await pick(app, 'to', 'cleveland');
  await wait(app, true);
  await app.tap('#look');
  await app.see('#look', 'Looking for the road…');
  await app.tap('#clear');
  await app.see('#look', 'Find courthouses');
  await go(app);
  await pause(200);
  await isEmpty(app);
});
it('after saving, the next custom trip starts empty', async ({phone}) => {
  const {app} = await start(phone);
  await make(app);
  await app.tap('#keep');
  await app.tap('#ownok');
  await app.see('#tripsaid', /^Saved\./);
  await app.tap('#goback');
  await app.tap('#custom');
  await isEmpty(app);
  await until(() => onPhone(app, 'route'), EMPTY);
});
it('one that was never saved can be removed in the list too, and its route goes with it', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await make(app);
  await app.tap('#goback');
  await app.tap('#goback');
  const remove = () => app.$('button[aria-label="Remove Columbus to Cleveland"]').tap();
  await remove();
  await app.see('#ask h2', 'Remove Columbus to Cleveland?');
  await app.no();
  await app.see('#lastcustom', /Not saved yet/);
  await remove();
  await app.yes();
  await app.see('#tripsaid', 'Removed Columbus to Cleveland. Your visits are unchanged.');
  assert.equal(await app.$('#lastcustom').count(), 0);
  assert.equal(await focus(app), 'trip');
  await until(() => onPhone(app, 'custom'), null);
  await app.tap('#custom');
  await isEmpty(app);
});
it('Change it goes back to the form with everything filled in, and nothing is asked again', async ({
  phone,
}) => {
  const {p, app: first} = await start(phone);
  let app = first;
  await make(app);
  const n = (await asked(app)).length;
  await app.see('#reroute', 'Change it');
  await app.tap('#reroute');
  await app.see('#trip h2', 'Custom trip');
  assert.equal(await app.$('#fromtown').inputValue(), 'Columbus');
  assert.equal(await app.$('#totown').inputValue(), 'Cleveland');
  await app.see('#wayfound', /^6 courthouses/);
  await app.$('#miles').fill('25');
  await app.$('#miles').blur();
  const wide = await app.text('#wayfound');
  await pause(500);
  assert.equal((await asked(app)).length, n);
  await app.close();
  app = await p.open();
  assert.equal(await app.$('#trip').count(), 0, 'it opens on the whole map');
  await plan(app);
  await app.see('#wayfound', wide, 'and it is all still there');
  await pick(app, 'to', 'toledo');
  assert.equal(await app.$('#roadline').count(), 0, 'another end needs another road');
});
it('Change it starts from the trip that is open, also after another one was looked up', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await make(app);
  await app.tap('#reroute');
  await pick(app, 'from', 'toledo');
  await app.tap('#goback');
  await app.tap('#lastcustom');
  await app.see('#trip h2', 'Columbus to Cleveland');
  await app.tap('#reroute');
  await until(() => app.$('#fromtown').inputValue(), 'Columbus');
  assert.equal(await app.$('#roadline').count(), 0);
});
it('when the visits cannot be read, a trip can still be made, but nobody knows which to leave out', async ({
  phone,
}) => {
  const p = await phone();
  await p.addInitScript(service);
  await p.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('x', 'UnknownError');
    };
  });
  const app = await p.open(false);
  await app.see('#note', /./);
  const why = await app.text('#note');
  await until(() => app.$('.co').count(), 88);
  await fillIn(app);
  await app.see('#note', why, 'it says so here too');
  for (const s of ['#unseen', '#looknew']) assert.equal(await app.$(s).isDisabled(), true, s);
  await app.tap('#look');
  await app.see('#trip h2', 'Columbus to Cleveland');
  assert.equal(await app.text('#tripdone'), '');
  await app.tap('#reroute');
  await app.see('#wayfound', '6 courthouses within 10 miles of this road.');
});
it('when the route service cannot be reached it says so, and trying again works', async ({
  phone,
}) => {
  const {app} = await start(phone);
  const fail = how =>
    app.page.evaluate(how => {
      self.roadFails = how;
    }, how);
  await plan(app);
  await pick(app, 'from', 'columbus');
  await pick(app, 'to', 'cleveland');
  await fail('offline');
  await app.tap('#look');
  await app.see(
    '#roadwhy',
    "Couldn't reach the route service. Make sure you have a signal, then try again.",
  );
  await fail(429);
  await app.tap('#look');
  await app.see('#roadwhy', 'The route service is busy or has a problem. Try again in a minute.');
  await fail(400);
  await app.tap('#look');
  await app.see('#roadwhy', /^The route service didn't find a road/);
  await pick(app, 'to', 'akron');
  assert.equal(await app.$('#roadwhy').isVisible(), false, 'it was about another place');
  // the road comes, and the drive through the stops doesn't
  await app.page.evaluate(() => {
    self.roadGood = 1;
    self.roadFails = 'offline';
  });
  await app.tap('#look');
  await app.see('#roadwhy', /^Couldn't reach the route service/);
  await app.see('#wayfound', /courthouses/);
  await app.see('#trip h2', 'Custom trip');
  const n = (await asked(app)).length;
  await fail('');
  await app.tap('#look');
  await app.see('#trip h2', 'Columbus to Akron');
  assert.equal((await asked(app)).length, n + 2, 'only about the drive');
});
it('an answer that comes after something else was chosen is not used, and the button says what is going on', async ({
  phone,
}) => {
  const {app} = await start(phone);
  const many = n => until(async () => (await asked(app)).length, n);
  const nothing = async () => {
    await go(app);
    await pause(200);
    await app.see('#trip h2', 'Custom trip');
  };
  await fillIn(app);
  await wait(app, true);
  await app.tap('#look');
  await app.see('#look', 'Looking for the road…');
  assert.equal(await app.$('#look').isDisabled(), true);
  await app.$('#look').dispatchEvent('click');
  await pick(app, 'to', 'toledo');
  await app.see('#look', 'Find courthouses');
  assert.equal(await app.$('#look').isDisabled(), false, 'nobody is looking for this one');
  await nothing();
  assert.equal(await app.$('#roadline').count(), 0);
  // another distance makes another trip, but the road is the same
  await app.tap('#look');
  await many(2);
  await app.$('#slide').fill('15');
  await app.see('#look', 'Find courthouses');
  await nothing();
  await app.see('#wayfound', /within 15 miles/);
  await pause(1200);
  await many(2);
  // so now only the drive is asked for
  await app.tap('#look');
  await app.see('#look', 'Working out the drive…');
  await many(3);
  await app.$('#slide').fill('20');
  await app.see('#look', 'Find courthouses');
  await nothing();
  // and so does going somewhere else, also when you come back
  await app.tap('#look');
  await many(4);
  await app.tap('#goback');
  await app.tap('#custom');
  await app.see('#look', 'Find courthouses');
  await nothing();
  await app.tap('#look');
  await many(5);
  await app.tap('#tripoff');
  await go(app);
  await pause(200);
  assert.equal(await app.$('#trip').count(), 0, 'closed is closed');
});
it('closing it stops waiting for a tap, so the next one is for near me', async ({phone}) => {
  const p = await phone({}, () => {
    Object.defineProperty(navigator, 'standalone', {value: true});
    navigator.geolocation.getCurrentPosition = (a, b) => setTimeout(() => b({code: 1}), 50);
  });
  const app = await p.open();
  await plan(app);
  await app.tap('#fromspot');
  await app.see('#note', /^Tap the map where you start\./);
  assert.equal(await app.$('#map').isVisible(), true);
  await app.tap('#tripoff');
  await app.see('#note', /^Tap a county/);
  await app.tap('#nearon');
  await app.tap('#spot');
  await until(() => app.page.evaluate(() => scrollY), 0);
  const {x, y, width, height} = await app.$('path[data-f="39173"]').boundingBox();
  await app.page.touchscreen.tap(x + width / 2, y + height / 2);
  await app.see('#found', /your spot near /);
  await plan(app);
  assert.equal(await app.$('#fromtown').inputValue(), '');
});
it('your location for one end and a tap on the map for the other, whichever is first', async ({
  phone,
}) => {
  const p = await phone({}, () => {
    Object.defineProperty(navigator, 'standalone', {value: true});
    navigator.geolocation.getCurrentPosition = ok => {
      self.answer = (latitude, longitude) => ok({coords: {latitude, longitude}});
    };
  });
  const app = await p.open();
  await plan(app);
  await app.tap('#fromme');
  await app.tap('#tospot');
  await app.page.evaluate(
    ([lat, lng]) => self.answer(lat, lng),
    [statehouse.latitude, statehouse.longitude],
  );
  await until(() => app.$('#fromtown').inputValue(), 'Near Columbus');
  await app.see('#note', /^Tap the map where you're going\./, 'still waiting');
  await until(() => app.page.evaluate(() => scrollY), 0);
  const {x, y, width, height} = await app.$('path[data-f="39173"]').boundingBox();
  await app.page.touchscreen.tap(x + width / 2, y + height / 2);
  await until(() => app.$('#totown').inputValue(), /^Near /);
  assert.equal(await app.$('#card').count(), 0);
});
it('a road that comes after it is closed leaves the map alone, and is there next time', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await fillIn(app);
  await wait(app, true);
  await app.tap('#look');
  await until(async () => (await asked(app)).length, 1);
  await app.tap('#tripoff');
  await app.tap('#zin');
  await app.tap('#zin');
  const view = () => app.$('#map > g').getAttribute('transform');
  const was = await view();
  await go(app);
  await pause(1300);
  assert.equal(await view(), was);
  assert.equal((await asked(app)).length, 1, 'nobody needs the drive');
  await plan(app);
  await app.see('#wayfound', /^6 courthouses/);
});
it('the keyboard keeps its place, and what is going on is read out', async ({phone}) => {
  const {app} = await start(phone);
  await plan(app);
  const says = () => app.$('#go-on[role=status]').innerText();
  assert.match(await says(), /^Choose where you start/, 'it is there from the start');
  await pick(app, 'from', 'columbus');
  await pick(app, 'to', 'cleveland');
  await wait(app, true);
  await app.$('#look').focus();
  await app.page.keyboard.press('Enter');
  await app.see('#look', 'Looking for the road…');
  assert.equal(await focus(app), 'look');
  await go(app);
  await app.see('#wayfound', /^6 courthouses/);
  assert.match(await says(), /straight there\.\s+6 courthouses/);
  await app.see('#look', 'Working out the drive…');
  for (const n of [2, 3]) {
    await until(async () => (await asked(app)).length, n);
    assert.equal(await focus(app), 'look');
    await app.see('#look', 'Working out the drive…');
    await go(app);
  }
  await found(app);
  assert.equal(await focus(app), 'trip');
});
it('the form shows the map only while a spot is picked on it', async ({phone}) => {
  const {app} = await start(phone);
  await plan(app);
  await pick(app, 'from', 'columbus');
  assert.equal(await app.$('#map').count(), 0);
  await app.page.evaluate(() => scrollTo(0, 1e6));
  await app.tap('#tospot');
  await until(() => app.page.evaluate(() => scrollY), 0, 'up to the map');
  await app.see('#note', "Tap the map where you're going. Cancel");
  assert.equal(await app.$('#map').isVisible(), true);
  assert.equal(await app.$('#map > g').getAttribute('transform'), 'translate(0 0) scale(1)');
  assert.deepEqual(await marks(app), ['A'], 'where the other end is');
  await app.tap('#nopick');
  assert.equal(await app.$('#map').count(), 0);
  assert.equal(await app.text('#note'), '');
  assert.equal(await app.$('#fromtown').inputValue(), 'Columbus');
  // with both ends known it is still all of Ohio to pick from
  await pick(app, 'to', 'delaware');
  await app.tap('#fromspot');
  assert.equal(await app.$('#map > g').getAttribute('transform'), 'translate(0 0) scale(1)');
  await app.tap('#fromspot');
  assert.equal(await app.$('#map').count(), 0, 'the same button puts it away');
  assert.equal(await app.page.evaluate(() => scrollY), 0);
});
it('the ends can be where you are, or a tap on the map', async ({phone}) => {
  const {app} = await start(phone, here);
  await plan(app);
  await app.tap('#fromme');
  await until(() => app.$('#fromtown').inputValue(), 'Near Columbus');
  await app.tap('#tospot');
  await app.see('#note', "Tap the map where you're going. Cancel");
  await app.tap('#nopick');
  await app.see('#tospot', 'Tap the map');
  await app.tap('#tospot');
  await until(() => app.page.evaluate(() => scrollY), 0);
  const {x, y, width, height} = await app.$('path[data-f="39173"]').boundingBox();
  await app.page.touchscreen.tap(x + width / 2, y + height / 2);
  await until(() => app.$('#totown').inputValue(), /^Near /);
  assert.equal(await app.$('#card').isVisible(), false);
  assert.equal(await app.$('#map').count(), 0, 'back to the form');
  await app.tap('#look');
  await found(app);
  assert.deepEqual(await marks(app), ['A', 'B']);
  await app.tap('#reroute');
  await app.tap('#tome');
  await app.see('#lack', 'Those two places are the same. Choose another one.');
  assert.equal(await app.$('#look').isDisabled(), true);
  await app.tap('#tripoff');
  await app.tap('#nearon');
  await app.see('#found', /where you are/, 'near me has a place of its own');
});
it('a tap near a city outside Ohio is named after that city', async ({phone}) => {
  const {app} = await start(phone);
  await plan(app);
  await app.tap('#tospot');
  await until(() => app.page.evaluate(() => scrollY), 0);
  const map = await app.$('#map').boundingBox();
  const [, ...wheeling] = AROUND.find(([name]) => name === 'Wheeling, WV');
  const [x, y] = ohio.toMap(...wheeling).map(n => (n * map.width) / 1000);
  await app.page.touchscreen.tap(map.x + x, map.y + y);
  await until(() => app.$('#totown').inputValue(), 'Near Wheeling, WV');
  await pick(app, 'from', 'columbus');
  await app.tap('#look');
  await app.see('#trip h2', 'Columbus to Wheeling, WV');
  await app.see('#tripback', /^Then on to where you're going: /);
});
it('without permission it says so for that end, and a town still works', async ({phone}) => {
  const p = await phone({}, () => {
    Object.defineProperty(navigator, 'standalone', {value: true});
    navigator.geolocation.getCurrentPosition = (a, b) => setTimeout(() => b({code: 1}), 50);
  });
  const app = await p.open();
  await plan(app);
  await app.tap('#tome');
  await app.see('#totownhint', /didn't allow it/);
  assert.equal(await app.$('#fromtownhint').isVisible(), false);
  await pick(app, 'to', 'lima');
  await until(() => app.$('#totownhint').isVisible(), false);
});
it('it can lead out of Ohio, and the map marks the end where it leaves', async ({phone}) => {
  const {app} = await start(phone);
  await make(app, 'columbus', 'indianapolis');
  await app.see('#trip h2', 'Columbus to Indianapolis, IN');
  await app.see('#tripback', /^Then on to Indianapolis, IN: /);
  assert.deepEqual((await names(app)).slice(0, 3), ['Franklin', 'Madison', 'Clark']);
  // the letters are inside the map, and B is where the line crosses its edge
  const seen = await app.page.evaluate(() => {
    const box = e => e.getBoundingClientRect();
    const map = box(document.querySelector('#map'));
    const line = document.querySelector('#tripline');
    const all = line.getTotalLength();
    const {a, d, e, f} = line.getScreenCTM();
    let at = all;
    const x = () => line.getPointAtLength(at).x;
    while (at > 0 && x() < 0) at--;
    const p = line.getPointAtLength(at);
    const b = box(document.querySelectorAll('#ends circle')[1]);
    return {
      inside: [...document.querySelectorAll('#ends rect')].map(
        r => box(r).left >= map.left && box(r).right <= map.right,
      ),
      away: Math.hypot(b.x + b.width / 2 - (p.x * a + e), b.y + b.height / 2 - (p.y * d + f)),
    };
  });
  assert.deepEqual(seen.inside, [true, true]);
  assert.ok(seen.away < 1.5, `B is ${seen.away} pixels from where the road leaves`);
});
it('a backup never says where you start: only the closest town, and nothing of the way there', async ({
  phone,
}) => {
  const {app} = await start(phone, {
    ...here,
    // a made-up spot, away from every town and courthouse
    geolocation: {latitude: 40.1, longitude: -82.7, accuracy: 12},
  });
  await app.mark('39049');
  await plan(app);
  await app.tap('#fromme');
  const near = await until(() => app.$('#fromtown').inputValue(), Boolean);
  const closest = near.replace('Near ', '');
  await pick(app, 'to', 'cleveland');
  await app.tap('#look');
  await found(app);
  await app.tap('#keep');
  await app.tap('#ownok');
  await app.see('#tripsaid', /^Saved\./);
  const had = await app.stops();
  const file = await app.backup();
  const b = await app.shared();
  const {data} = readBackup(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const [{way, stops}] = data.trips;
  const [lat, lng] = town(closest);
  assert.deepEqual(way.from, {lat, lng, town: closest, spot: true});
  assert.deepEqual(way.line[0], [lat, lng]);
  assert.deepEqual(way.line[1], courthouse(stops[0][0]));
  assert.deepEqual([way.first[0] % 5, way.first[1] % 5], [0, 0]);
  const text = b.toString('latin1');
  assert.doesNotMatch(text, /40\.1,\s+-82\.7\b/);
  assert.doesNotMatch(text, /"(route|custom|near)"/, 'nor what else the phone remembers');

  // and on a new phone it is the same trip, from that town
  const next = await (await phone()).open();
  await next.give('#old', file);
  await next.tap('#ismine');
  await next.see('#told', '1 visit added. 1 saved trip added.');
  await next.tap('#menuoff');
  await next.tap('#plan');
  await next.$('#mytrips li > button').tap();
  await next.see('#tripsum', new RegExp(`^${had.length} stops · `));
  assert.deepEqual(await next.stops(), had);
  assert.deepEqual(await marks(next), ['A', 'B']);
  await next.tap('#trip summary');
  await next.see('#trip details', /If this trip came back from a backup, your own start/);
});
it('the stops of a trip from A to B open together, with B after the last one', async ({phone}) => {
  const {app} = await start(phone);
  await restore(app, ['39049']);
  await make(app);
  await app.see('#nextstops', 'Last 5 stops and B in Apple Maps');
  const q = new URL(await app.$('#nextstops').getAttribute('href')).searchParams;
  assert.equal(q.getAll('waypoint').length, 5);
  assert.equal(q.get('destination'), 'Cleveland, OH');
});
/* ---------- courthouses not visited yet, by any road ---------- */
const fipsOf = name => counties.find(c => c.county === name).fips;
// the trips to pick from: how many stops each has, how much longer it is in minutes, and where
const offered = async app =>
  (await app.$('#choices button').all()).reduce(async (all, button) => {
    const [title, drive, more, where] = await button.locator('b, span').allTextContents();
    const [, h = 0, min = 0] = more.match(/^(?:(\d+) h ?)?(?:(\d+) min )?longer than/) ?? [];
    return [
      ...(await all),
      {n: +title.match(/^(\d+) new courthouses?$/)[1], drive, more: 60 * h + +min, where},
    ];
  }, []);
const asks = async app => (await asked(app)).map(url => url.match(/org\/(\w+)/)[1]);
// a trip with every stop visited
async function finished(app) {
  await restore(app, LAKE.map(fipsOf));
  await make(app);
  await app.see('#next', /You've visited every stop on this trip\./);
}
it('a finished trip can look for courthouses not visited yet, with up to three trips to pick from', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await finished(app);
  await app.see(
    '.another',
    /This sends your start, your end and the courthouses not visited yet to the route service/,
  );
  const before = (await asked(app)).length;
  await app.tap('#looknew');
  await app.see('#trip h2', 'New courthouses');
  assert.equal(await focus(app), 'trip');
  for (const s of ['#map', '#rows']) assert.equal(await app.$(s).count(), 0, `without ${s}`);
  const trips = await offered(app);
  assert.ok(trips.length > 1 && trips.length <= 3, `${trips.length} of them`);
  const [table, ...roads] = (await asked(app)).slice(before);
  assert.equal(table.split(';').length, 84, 'both ends and the 82 that are left');
  assert.equal(roads.length, trips.length, 'one drive for each');
  trips.forEach((trip, i) => {
    assert.ok(trip.n > (trips[i - 1]?.n ?? 0), 'each has more of them');
    assert.ok(trip.more <= [31, 61, 121][i + 3 - trips.length], `${trip.more} min longer`);
    const where = trip.where.split(/, | and /);
    assert.equal(where.length, trip.n);
    assert.deepEqual(
      where.filter(name => LAKE.includes(name)),
      [],
      'none that is visited',
    );
  });
  await app.see('#trip', /OpenStreetMap, under the Open Database License\./);
  await app.tap('#choices button >> nth=1');
  await app.see('#trip h2', 'Columbus to Cleveland');
  await app.see('#unsaved', 'Not saved yet');
  await app.see('#tripdone', `0 of ${trips[1].n} visited`);
  assert.equal(
    (await app.stops()).map(s => s.replace(/^\d+ /, '')).join(', '),
    trips[1].where.replace(' and ', ', '),
  );
  await app.see('#tripsum', `${trips[1].n} stops · ${trips[1].drive}`);
  assert.ok(await line(app), 'the road is on the map');
  assert.deepEqual(await marks(app), ['A', 'B']);
});
it('back leads from the trip that was picked to the others, and nothing is asked again', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await finished(app);
  await app.tap('#keep');
  await app.$('#ownname').fill('To the lake');
  await app.tap('#ownok');
  await app.see('#trip h2', 'To the lake');
  await app.tap('#looknew');
  await app.see('#trip h2', 'New courthouses');
  const trips = await offered(app);
  const n = (await asked(app)).length;
  await app.tap('#choices button >> nth=0');
  await app.see('#tripdone', `0 of ${trips[0].n} visited`);
  await app.tap('#goback');
  await app.see('#trip h2', 'New courthouses');
  assert.deepEqual(await offered(app), trips);
  await app.tap('#choices button >> nth=1');
  await app.see('#tripdone', `0 of ${trips[1].n} visited`);
  await app.tap('#goback');
  await app.tap('#goback');
  await app.see('#trip h2', 'To the lake');
  // the same ones again
  await app.tap('#looknew');
  await app.see('#trip h2', 'New courthouses');
  assert.deepEqual(await offered(app), trips);
  assert.equal((await asked(app)).length, n);
  // and the one that was picked can be changed like any other
  await app.tap('#choices button >> nth=0');
  await app.tap('#reroute');
  await app.see('#trip h2', 'Custom trip');
  assert.deepEqual(
    [await app.$('#fromtown').inputValue(), await app.$('#totown').inputValue()],
    ['Columbus', 'Cleveland'],
  );
});
it('the form can look for them too, and the distance on it makes no difference', async ({
  phone,
}) => {
  const {app} = await start(phone);
  await restore(app, LAKE.map(fipsOf));
  await plan(app);
  assert.equal(await app.$('#looknew').isDisabled(), true, 'there is no start and no end yet');
  await app.$('#looknew').dispatchEvent('click');
  await pick(app, 'from', 'columbus');
  await pick(app, 'to', 'cleveland');
  await app.$('#miles').fill('1');
  await app.$('#miles').blur();
  assert.deepEqual(await asked(app), [], 'nothing has been sent');
  await app.tap('#looknew');
  await app.see('#trip h2', 'New courthouses');
  const trips = await offered(app);
  assert.ok(trips[0].n > 1);
  assert.deepEqual(await asks(app), ['table', ...trips.map(() => 'route')]);
  await app.tap('#goback');
  await app.see('#trip h2', 'Custom trip');
  assert.equal(await app.$('#miles').inputValue(), '1', 'the form is as it was');
});
it('when there are no new ones it says why, and the trip stays open', async ({phone}) => {
  const {app} = await start(phone);
  await finished(app);
  const fail = how =>
    app.page.evaluate(how => {
      self.roadFails = how;
    }, how);
  await fail('offline');
  await app.tap('#looknew');
  await app.see('#nonew', /^Couldn't reach the route service\./);
  assert.equal(await app.$('#looknew').isDisabled(), false, 'it can be tried again');
  await fail('');
  await app.tap('#tripoff');
  await restore(
    app,
    counties.map(c => c.fips),
  );
  await app.tap('#plan');
  await app.tap('#lastcustom');
  await app.see('#next', /You've visited every stop on this trip\./);
  const n = (await asked(app)).length;
  await app.tap('#looknew');
  await app.see('#nonew', 'No courthouse is left to visit with up to 2 hours of extra driving.');
  assert.equal((await asked(app)).length, n, 'there was nothing to ask');
  await app.see('#trip h2', 'Columbus to Cleveland');
});
it('an answer that comes once something else is on the screen is not used', async ({phone}) => {
  const {app} = await start(phone);
  await finished(app);
  const n = (await asked(app)).length;
  await wait(app, true);
  await app.tap('#looknew');
  await app.see('#looknew', 'Looking for new ones…');
  assert.equal(await app.$('#looknew').isDisabled(), true);
  await app.$('#looknew').dispatchEvent('click');
  await until(async () => (await asked(app)).length, n + 1);
  await app.tap('#goback');
  await app.see('#trip h2', 'Custom trip');
  await go(app);
  await pause(1300); // longer than the wait between two questions
  await app.see('#trip h2', 'Custom trip');
  assert.equal((await asked(app)).length, n + 1, 'nor by the second tap');
  // other ends on the form while it looks
  await app.tap('#looknew');
  await until(async () => (await asked(app)).length, n + 2);
  await pick(app, 'to', 'toledo');
  await app.see('#looknew', 'Look for new courthouses');
  await go(app);
  await pause(300);
  await app.see('#trip h2', 'Custom trip');
  assert.equal((await asked(app)).length, n + 2, 'and nothing more was asked');
});
it('a loop does not look for others, because it has no start and end', async ({phone}) => {
  const {app} = await start(phone);
  await restore(
    app,
    counties.map(c => c.fips),
  );
  await app.trip('Central Ohio');
  await app.see('#next', "You've visited every stop on this trip.");
  assert.equal(await app.$('#looknew').count(), 0);
});
it('it fits a small phone, in dark mode too, with the longest names, and everything to tap is big enough', async ({
  phone,
}) => {
  for (const o of [
    {viewport: {width: 320, height: 568}},
    {viewport: {width: 390, height: 760}, colorScheme: 'dark'},
  ]) {
    const {app} = await start(phone, o);
    const wide = () => app.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const small = () =>
      app.page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '#trip button, #trip label:has(input), #trip input:not([type=checkbox])',
          ),
        ]
          .filter(b => b.checkVisibility() && b.getBoundingClientRect().height < 43.5)
          .map(b => b.id || b.textContent),
      );
    await app.tap('#plan');
    assert.deepEqual([await wide(), await small()], [0, []]);
    await app.tap('#custom');
    assert.deepEqual([await wide(), await small()], [0, []]);
    await pick(app, 'from', 'washington court');
    await pick(app, 'to', 'oakwood (near cl');
    await app.tap('#look');
    await app.see('#trip h2', 'Washington Court House to Oakwood (near Cleveland)');
    assert.deepEqual([await wide(), await small()], [0, []]);
    await app.tap('#keep');
    assert.equal((await app.$('#ownname').inputValue()).length, 40);
    await app.tap('#ownno');
    await app.tap('#reroute');
    await app.see('#wayfound', /courthouses/);
    assert.deepEqual([await wide(), await small()], [0, []]);
    await app.tap('#looknew');
    await app.see('#trip h2', 'New courthouses');
    assert.deepEqual([await wide(), await small()], [0, []]);
    await app.tap('#goback');
    await app.tap('#look');
    await app.tap('#keep');
    await app.tap('#ownok');
    await app.tap('#redo');
    await app.see('#tripsaid', /^This is still the best order/);
    assert.deepEqual([await wide(), await small()], [0, []]);
    await app.tap('#goback');
    assert.deepEqual([await wide(), await small()], [0, []]);
    await app.close();
  }
});
