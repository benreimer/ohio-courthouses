// Asking the route service for a road, or for the drive times between places. It is a free service
// with rules of its own, so what is asked, how often, and what happens when it doesn't answer all
// matter.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {routeService} from '../../app/routing/routeService.ts';
const road = (places, ask, patience) => routeService(ask, patience).road(places);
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

// continue_straight: or else it drives on past each stop before it turns around, which adds
// minutes that the drive times don't have
test('it asks for the places in order, and nothing else', async () => {
  const ask = web(answer());
  const got = await road([A, B], ask);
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
    'https://router.project-osrm.org/route/v1/driving/-83,40;-82,41?overview=full&geometries=geojson&continue_straight=false&skip_waypoints=true',
  );
});
test('a spot is sent no more exactly than it needs to be', async () => {
  const ask = web(answer());
  await road([A, C], ask);
  assert.match(ask.asked[0].url, /-81\.5,41\.1235\?/);
});
test('each part of the drive comes back by itself', async () => {
  const legs = [
    {distance: 4200.5, duration: 380.2},
    {distance: 42927.2, duration: 2398.8},
  ];
  const got = await road([A, B, C], web(answer({legs})));
  assert.deepEqual(got.legs, [
    [2.6, 6],
    [26.7, 40],
  ]);
});
test('it never asks more than once a second, also when the first one failed', async () => {
  const ask = web(() => {
    throw new TypeError('no signal');
  });
  const service = routeService(ask);
  await Promise.all([service.road([A, B]), service.road([A, C]), service.road([A, B])]);
  const [a, b, c] = ask.asked.map(x => x.at);
  assert.ok(b - a >= 1000 && c - b >= 1000, `${b - a} and ${c - b}`);
});
test('the road is thinned before anyone gets it', async () => {
  const coordinates = Array.from({length: 500}, (_, i) => [-83 + i / 500, 40 + i / 500]);
  const {line} = await road([A, B], web(answer({geometry: {coordinates}})));
  assert.equal(line.length, 2, 'straight, so its ends are enough');
});
test('when there is no road, it says why', async () => {
  const ask = reply => road([A, B], web(reply));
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
test('the drive times between every two places come back in one answer', async () => {
  const durations = [
    [0, 600.4, 1200],
    [660, 0, 300],
    [1260, 330, 0],
  ];
  const ask = web({code: 'Ok', durations});
  assert.deepEqual(await routeService(ask).times([A, B, C]), durations);
  assert.equal(
    ask.asked[0].url,
    'https://router.project-osrm.org/table/v1/driving/-83,40;-82,41;-81.5,41.1235?annotations=duration&skip_waypoints=true',
  );
});
test('drive times that make no sense are no answer', async () => {
  const times = (reply, places = [A, B]) => routeService(web(reply)).times(places);
  const two = [
    [0, 5],
    [5, 0],
  ];
  for (const odd of [
    {},
    {durations: null},
    {durations: [[0, 5]]},
    {durations: [[0, 5], [5]]},
    {durations: [...two, [1, 2]]},
    {
      durations: [
        [0, 'x'],
        [5, 0],
      ],
    },
    {
      durations: [
        [0, -5],
        [5, 0],
      ],
    },
  ])
    assert.equal(await times(odd), 'busy', JSON.stringify(odd));
  assert.deepEqual(await times({durations: two}), two);
  // that is how it says that there is no road between two of them
  const apart = [
    [0, null],
    [null, 0],
  ];
  assert.equal(await times({durations: apart}), 'none');
  assert.equal(await times(() => new Response('', {status: 400})), 'none');
});
test('both kinds of question wait for each other', async () => {
  const ask = web(answer());
  const service = routeService(ask);
  await Promise.all([service.road([A, B]), service.times([A, B, C])]);
  const [a, b] = ask.asked.map(x => x.at);
  assert.ok(b - a >= 1000, `${b - a}`);
});
test('the wait counts from the last question, so a slow answer is not waited for twice', async () => {
  const ask = web(async () => {
    await new Promise(ok => setTimeout(ok, 700));
    return Response.json(answer());
  });
  const service = routeService(ask);
  await service.road([A, B]);
  await service.road([A, C]);
  const [a, b] = ask.asked.map(x => x.at);
  assert.ok(b - a >= 1000 && b - a < 1500, `${b - a}`);
});
test('it gives up after a while', async () => {
  const ask = web(
    o => new Promise((_, no) => o.signal.addEventListener('abort', () => no(o.signal.reason))),
  );
  assert.equal(await road([A, B], ask, 30), 'slow');
});
