// Asking the route service for a road. It is a free service with rules of its own, so what is
// asked, how often, and what happens when it doesn't answer all matter.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = async () => (await import('../../app/roads.ts?' + Math.random())).findRoad;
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
test('when there is no road, it says why', async () => {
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
  for (const [why, reply] of Object.entries(cases))
    assert.equal(await (await load())([A, B], web(reply)), why);
  assert.equal(
    await (
      await load()
    )(
      [A, B],
      web(() => new Response('', {status: 503})),
    ),
    'busy',
  );
  for (const odd of [
    '<html>',
    {},
    {routes: []},
    answer({legs: []}),
    answer({distance: null}),
    answer({geometry: {coordinates: [[-83, 40]]}}),
  ])
    assert.equal(
      await (
        await load()
      )(
        [A, B],
        web(() => new Response(typeof odd === 'string' ? odd : JSON.stringify(odd))),
      ),
      'none',
      JSON.stringify(odd),
    );
});
test('it gives up after a while', async () => {
  const ask = web(
    o => new Promise((_, no) => o.signal.addEventListener('abort', () => no(o.signal.reason))),
  );
  assert.equal(await (await load())([A, B], ask, 30), 'slow');
});
