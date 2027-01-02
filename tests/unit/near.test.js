// Near me: asking the phone where it is, and what the panel says.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {north} from './made-up.js';
const load = () => import('../../app/near/nearView.ts');
const find = async (...a) => (await import('../../app/near/location.ts')).findMe(...a);
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const answers = (latitude, longitude) => ({
  getCurrentPosition: ok =>
    setTimeout(() => ok({coords: {latitude, longitude, accuracy: 1609.344}}), 1),
});
const refuses = code => ({getCurrentPosition: (ok, no) => setTimeout(() => no({code}), 1)});
const towns = [
  ['Columbus', 39.9612, -82.9988],
  ['Findlay', 41.04, -83.65],
];
const near = {
  on: true,
  miles: 50,
  lat: 39.96,
  lng: -83,
  label: 'where you are',
  gps: true,
  setAt: '2026-01-05T15:04:00.000Z',
};
const now = new Date('2026-01-07T12:00:00');
const place = (county, miles, been = false) => ({
  id: county,
  list: 'courthouse',
  county,
  town: '',
  name: county,
  called: `${county} County`,
  president: '',
  at: north([near.lat, near.lng], miles),
  visit: null,
  friends: [],
  been,
});
const WHYS = ['slow', 'none', 'far', 'refused', 'lost'];

test('where the phone is, to about three feet', async () => {
  assert.deepEqual(await find(answers(39.9612 + 3.4e-5, -82.9988 - 7.7e-5)), {
    lng: -82.99888,
    lat: 39.96123,
    within: 1, // miles, and the phone says it in meters
  });
});
test('asks for a fresh and exact place', async () => {
  let asked;
  await find({
    getCurrentPosition: (ok, no, how) => {
      asked = how;
      ok({coords: {latitude: 40, longitude: -83}});
    },
  });
  assert.deepEqual(asked, {enableHighAccuracy: true, timeout: 12000, maximumAge: 0});
});
test('each way it can fail has its own reason, and no words', async () => {
  assert.equal(await find(undefined), 'none');
  assert.equal(await find(refuses(1)), 'refused');
  assert.equal(await find(refuses(2)), 'lost');
  assert.equal(await find(refuses(3)), 'lost');
  assert.equal(await find(answers(28.5, -81.4)), 'far');
  assert.equal(await find(answers(40, -70)), 'far');
  assert.equal(await find({getCurrentPosition() {}}, 20), 'slow');
});
test('an answer that comes too late is ignored', async () => {
  let late;
  const job = find(
    {
      getCurrentPosition: ok => {
        late = ok;
      },
    },
    10,
  );
  assert.equal(await job, 'slow');
  late({coords: {latitude: 40, longitude: -83}});
  await wait(5);
  assert.equal(await job, 'slow');
});
// a browser to ask, in place of none
const browser = (navigator, run) => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: navigator});
  return run().finally(() => {
    if (real) Object.defineProperty(globalThis, 'navigator', real);
    else delete globalThis.navigator;
  });
};
test('whoever asks where the phone is while it is looking gets the same answer', async () => {
  const {whereAmI} = await import('../../app/near/location.ts');
  let asked = 0;
  const geolocation = {
    getCurrentPosition(ok) {
      asked++;
      setTimeout(() => ok({coords: {latitude: 40, longitude: -83, accuracy: 0}}), 5);
    },
  };
  await browser({geolocation}, async () => {
    const [a, b] = await Promise.all([whereAmI(), whereAmI()]);
    assert.deepEqual([a, b, asked], [{lat: 40, lng: -83, within: 0}, a, 1], 'one question');
    await whereAmI();
    assert.equal(asked, 2, 'and it looks again the next time');
  });
});
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/26.0 Safari/604.1';
const PIXEL = 'Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/150.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/150.0 Safari/537.36';
test('when the app is opened, an iPhone forgets that it would not ask, but not what it allowed', async () => {
  const {willNotAsk} = await import('../../app/near/location.ts');
  const hour = 3600_000;
  const say = (state, hoursAgo, userAgent) => {
    const query = state ? async () => ({state}) : () => Promise.reject(new Error('made up'));
    return browser({userAgent, permissions: {query}}, () =>
      willNotAsk(Date.now() - hoursAgo * hour),
    );
  };
  for (const phone of [IPHONE, PIXEL, MAC]) {
    assert.equal(await say('granted', 100, phone), true, phone);
    assert.equal(await say('denied', 1, phone), false, phone);
    assert.equal(await say(null, 1, phone), false, 'a browser that cannot say');
  }
  assert.equal(await say('prompt', 1, IPHONE), true);
  assert.equal(await say('prompt', 23, IPHONE), true);
  assert.equal(await say('prompt', 25, IPHONE), false, 'by then it asks again');
  assert.equal(await say('prompt', 1, PIXEL), false, 'there the answer can be trusted');
  assert.equal(await say('prompt', 1, MAC), false);
});
test('near me says why it could not find you, and what to do instead', async () => {
  const {noSpotNear} = await load();
  assert.deepEqual(Object.fromEntries(WHYS.map(why => [why, noSpotNear?.(why)])), {
    slow: "The phone didn't answer. Try again, or type a town.",
    none: "This browser can't read your location. Type a town or tap the map.",
    far: "You're a long way from Ohio. Type a town to start from instead.",
    refused:
      "The phone didn't allow it. Check Location Services in the phone's settings, or type a town.",
    lost: "The phone couldn't find where you are. Try again outside, or type a town.",
  });
});

test('what was found, and what is left', async () => {
  const {foundLine} = await load();
  const say = (places, o = {}, ready = true) => foundLine({...near, ...o}, places, ready);
  assert.equal(foundLine({on: true, miles: 50}, [], true), '', 'no starting point yet');
  assert.equal(
    say([place('Adams', 60), place('Franklin', 3), place('Madison', 25)]),
    '2 courthouses within 50 miles of where you are, none visited yet.',
  );
  assert.equal(
    say([place('Franklin', 3, true), place('Madison', 25)]),
    '2 courthouses within 50 miles of where you are, 1 not visited.',
  );
  assert.equal(
    say([place('Franklin', 3, true), place('Madison', 25, true)]),
    '2 courthouses within 50 miles of where you are, all visited.',
  );
  assert.equal(
    say([place('Franklin', 0.5, true)], {miles: 1}),
    '1 courthouse within 1 mile of where you are, already visited.',
  );
  assert.equal(
    say([place('Franklin', 3)], {}, false),
    '1 courthouse within 50 miles of where you are.',
    'nothing is claimed before the visits have loaded',
  );
  assert.equal(
    say([place('Adams', 60), place('Madison', 25.2)], {miles: 5, label: 'Lima'}),
    'No courthouses within 5 miles of Lima. The closest is Madison County, 25 miles away.',
  );
});
test('the hint: a problem first, then what to do, then where you were found', async () => {
  const {hintLine} = await load();
  const say = o => hintLine({near, towns, finding: false, why: null, now, ...o});
  assert.match(say({}), /^Near Columbus, found Jan 5 at \d+:\d\d [AP]M\.$/);
  assert.equal(say({why: 'slow'}), "The phone didn't answer. Try again, or type a town.");
  assert.equal(
    say({why: 'far', near: {on: true, miles: 50}}),
    "You're a long way from Ohio. Type a town to start from instead.",
  );
  assert.equal(say({finding: true}), '');
  assert.equal(
    say({near: {on: true, miles: 50}}),
    'Use your location, tap your spot on the map, or type a town.',
  );
  assert.equal(say({near: {...near, gps: false}}), '');
  assert.equal(say({near: {...near, setAt: ''}}), 'Near Columbus.');
});
test('only a real move is worth moving the map for', async () => {
  const {moved} = await load();
  assert.equal(moved(near, {lat: 39.961, lng: -83}), false);
  assert.equal(moved(near, {lat: 39.97, lng: -83}), true);
  assert.equal(moved({...near, gps: false}, {lat: 39.96, lng: -83}), true, 'it was a town before');
  assert.equal(moved({on: true, miles: 50}, {lat: 39.96, lng: -83}), true);
});
test('whether the starting point is still the one it was', async () => {
  const {sameStart} = await load();
  assert.equal(sameStart(near, {...near, miles: 10}), true);
  for (const o of [{lat: 40}, {lng: -82}, {on: false}, {gps: false, label: 'Columbus'}])
    assert.equal(sameStart(near, {...near, ...o}), false);
});

/* ---------- near me as a search: what the list, the map and the card ask it ---------- */
const from = (places, o = {}) => load().then(v => v.nearSearch({...near, ...o}, places));
const three = [place('Adams', 60), place('Franklin', 3, true), place('Madison', 25.4)];
const [adams, franklin, madison] = three;
test('near me stops at the edge, sorts by distance, and says how far', async () => {
  const s = await from(three);
  assert.deepEqual(three.map(s.includes), [false, true, true]);
  assert.deepEqual([...three].sort(s.order), [franklin, madison, adams]);
  assert.deepEqual(three.map(s.label), ['60 mi', '3 mi', '25 mi']);
  assert.deepEqual(three.map(s.number), ['', '', '']);
  assert.equal(s.byName, false);
  assert.equal(s.after, '');
  assert.equal((await from(three, {miles: 25})).includes(madison), false);
  assert.equal((await from(three, {miles: 26})).includes(madison), true);
  assert.equal(s.fact(madison), '25 miles from where you are.');
  assert.equal(
    (await from(three, {label: 'Lima'})).fact(place('Adams', 60)),
    '60 miles from Lima.',
    'also when it is too far for the list',
  );
});
test('near me draws a circle, and nothing else', async () => {
  const {map} = await from(three, {miles: 30});
  assert.deepEqual([map.circle.lat, map.circle.lng, map.circle.miles], [39.96, -83, 30]);
  assert.deepEqual([map.dots, map.stops, map.road, map.marks, map.next], [true, [], [], [], null]);
});
test('near me says what is left when nothing is in range', async () => {
  const s = await from(three, {miles: 10});
  const all = await from(
    three.map(p => ({...p, been: true})),
    {miles: 1},
  );
  const words =
    'Nothing left to visit in this range. The closest one left is Madison County, 25 miles away.';
  assert.equal(s.empty('todo', true), words);
  assert.equal(s.empty('all', true), words);
  assert.equal(s.empty('done', true), 'No visits in this range yet.');
  assert.equal(s.empty('done', false), 'No visits in this range yet.');
  assert.equal(all.empty('todo', true), '', 'the list has its own words when every one is visited');
});
test('near me is on for its panel only while it is what is showing', async () => {
  const {nearOf, nearing} = await load();
  const {on, ...rest} = near;
  assert.deepEqual(nearOf({showing: {what: 'near'}, near: rest}), near);
  for (const what of ['ohio', 'trips', 'trip'])
    assert.deepEqual(nearOf({showing: {what}, near: rest}), {...near, on: false});
  assert.equal(nearing(near), true);
  assert.equal(nearing({...near, on: false}), false);
  assert.equal(nearing({on: true, miles: 50}), false, 'no starting point yet');
});
test('a spot on the map is named after the closest town', async () => {
  const {spotLabel} = await load();
  assert.equal(spotLabel(towns, {lat: 40, lng: -83}), 'your spot near Columbus');
  assert.equal(spotLabel([], {lat: 40, lng: -83}), 'your spot');
});
