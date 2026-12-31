// Asking the route service for a road. It is a free service with rules of its own, so what is
// asked, how often, and what happens when it doesn't answer all matter.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const roads = () => import('../../app/roads.ts?' + Math.random());
const load = async () => (await roads()).findRoad;
const A = {lat: 40, lng: -83};
const B = {lat: 41, lng: -82};
const C = {lat: 41.123456, lng: -81.5};
const answer = (over = {}) => ({
  code: 'Ok',
  routes: [
    {
      distance: 160934.4,
      duration: 7200,
      legs: [{distance: 160934.4, duration: 7200, steps: []}],
      geometry: {
        type: 'LineString',
        coordinates: [
          [-83, 40],
          [-82.5, 40.6],
          [-82, 41],
        ],
      },
      ...over,
    },
  ],
});
const web = (reply, asked = []) =>
  Object.assign(
    async (url, o) => {
      asked.push({url, at: Date.now(), ...o});
      return typeof reply === 'function' ? reply(o) : Response.json(reply);
    },
    {asked},
  );

test('it asks for the places in order, and nothing else', async () => {
  const ask = web(answer());
  const got = await (await load())([A, B], ask);
  assert.deepEqual(got, {
    line: [
      [40, -83],
      [40.6, -82.5],
      [41, -82],
    ],
    miles: 100,
    minutes: 120,
    legs: [[100, 120]],
  });
  const {url} = ask.asked[0];
  assert.equal(
    url,
    'https://router.project-osrm.org/route/v1/driving/-83,40;-82,41?overview=full&geometries=geojson&skip_waypoints=true',
  );
});
test('a spot is sent no more exactly than it needs to be', async () => {
  const ask = web(answer());
  await (
    await load()
  )([A, C], ask);
  assert.match(ask.asked[0].url, /-81\.5,41\.1235\?/);
});
test('each part of the drive comes back by itself', async () => {
  const legs = [
    {distance: 4200.5, duration: 380.2},
    {distance: 42927.2, duration: 2398.8},
  ];
  const got = await (await load())([A, B, C], web(answer({legs})));
  assert.deepEqual(got.legs, [
    [2.6, 6],
    [26.7, 40],
  ]);
});
test('it never asks more than once a second, also when the first one failed', async () => {
  const findRoad = await load();
  const ask = web(() => {
    throw new TypeError('no signal');
  });
  await Promise.all([findRoad([A, B], ask), findRoad([A, C], ask), findRoad([A, B], ask)]);
  const [a, b, c] = ask.asked.map(x => x.at);
  assert.ok(b - a >= 1000 && c - b >= 1000, `${b - a} and ${c - b}`);
});
test('the road is thinned before anyone gets it', async () => {
  const coordinates = Array.from({length: 500}, (_, i) => [-83 + i / 500, 40 + i / 500]);
  const {line} = await (await load())([A, B], web(answer({geometry: {coordinates}})));
  assert.equal(line.length, 2, 'straight, so its ends are enough');
});
test('when there is no road, it says why', async () => {
  const ask = async reply => (await load())([A, B], web(reply));
  const cases = {
    offline: () => {
      throw new TypeError('Load failed');
    },
    slow: () => {
      throw new DOMException('x', 'TimeoutError');
    },
    busy: () => new Response('slow down', {status: 429}),
    none: () => Response.json({code: 'NoRoute'}, {status: 400}),
  };
  for (const [why, reply] of Object.entries(cases)) assert.equal(await ask(reply), why);
  // only the service itself can say that there is no road
  for (const status of [403, 404, 503])
    assert.equal(await ask(() => new Response('', {status})), 'busy', String(status));
  for (const odd of [
    '<html>',
    {},
    {routes: []},
    answer({legs: []}),
    answer({distance: null}),
    answer({duration: undefined}),
    answer({geometry: {coordinates: [[-83, 40]]}}),
  ]) {
    const text = typeof odd === 'string' ? odd : JSON.stringify(odd);
    assert.equal(await ask(() => new Response(text)), 'busy', text);
  }
});
// the same places in another order. at: where each one comes on the drive
const tour = (at, over = {}) => {
  const {routes} = answer({legs: at.slice(1).map(() => ({distance: 16093.44, duration: 900}))});
  return {code: 'Ok', trips: routes, waypoints: at.map(n => ({waypoint_index: n})), ...over};
};
test('for the best order it says which place comes when, from the first to the last', async () => {
  const {findTour} = await roads();
  const ask = web(tour([0, 3, 1, 2, 4]));
  const got = await findTour([A, B, C, A, B], ask);
  assert.deepEqual(got.order, [0, 2, 3, 1, 4], 'the third, the fourth, and then the second');
  assert.equal(got.legs.length, 4);
  assert.deepEqual([got.miles, got.minutes], [100, 120]);
  assert.equal(
    ask.asked[0].url,
    'https://router.project-osrm.org/trip/v1/driving/-83,40;-82,41;-81.5,41.1235;-83,40;-82,41?overview=full&geometries=geojson&source=first&destination=last&roundtrip=false',
  );
});
test('an order that makes no sense is no answer', async () => {
  const {findTour} = await roads();
  for (const odd of [
    tour([0, 1, 1, 3]), // one twice
    tour([1, 0, 2, 3]), // another start
    tour([0, 1, 3, 2]), // another end
    tour([0, 1, 2]),
    tour([0, 1, 2, 9]),
    tour([0, 1, 2, null]),
    tour([0, 1, 2, 3], {waypoints: undefined}),
    answer(),
  ])
    assert.equal(await findTour([A, B, C, A], web(odd)), 'busy', JSON.stringify(odd.waypoints));
  assert.equal(
    await findTour(
      [A, B, C],
      web(() => new Response('', {status: 400})),
    ),
    'none',
  );
});
test('both kinds of question wait for each other', async () => {
  const {findRoad, findTour} = await roads();
  const ask = web(answer());
  await Promise.all([findRoad([A, B], ask), findTour([A, B, C], ask)]);
  const [a, b] = ask.asked.map(x => x.at);
  assert.ok(b - a >= 1000, `${b - a}`);
});
test('it gives up after a while', async () => {
  const ask = web(
    o => new Promise((_, no) => o.signal.addEventListener('abort', () => no(o.signal.reason))),
  );
  assert.equal(await (await load())([A, B], ask, 30), 'slow');
});
