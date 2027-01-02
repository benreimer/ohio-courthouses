// Finding a route: a request goes in, and a route or the reason why there is none comes out. With
// a pretend route service. The finder knows no form and no screen, so neither do these.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {routeFinder} from '../../app/routing/routeFinder.ts';
import {CUSTOM, tripFrom} from '../../app/routing/route.ts';

const town = (name, lat, lng = -83) => ({lat, lng, town: name, spot: false});
const [south, north] = [town('South', 40), town('North', 41)];
const line = [
  [40, -83],
  [41, -83],
];
const place = (id, at) => ({id, at});
const [low, middle, high, far] = [
  place('39003', [40.2, -83.05]),
  place('39001', [40.5, -83]),
  place('39005', [40.8, -83.02]),
  place('39007', [40.7, -80.6]), // far off the road
];
const near = (miles = 10) => ({by: 'road', miles});
const REQUEST = {from: south, to: north, among: [middle, far, low, high], choose: near()};
// Every drive takes as long as the places are apart, and keeps what it was asked
function pretend(answers = []) {
  const asked = [];
  const reply = (kind, answer) => async places => {
    asked.push([kind, ...places.map(p => p.lat)]);
    const instead = answers.shift();
    if (typeof instead === 'function') instead();
    else if (instead) return instead;
    return answer(places);
  };
  const minutes = (a, b) => Math.round(Math.abs(a.lat - b.lat) * 100);
  return {
    asked,
    road: reply('road', places => ({
      line,
      miles: 70,
      minutes: 90,
      legs: places.slice(1).map((p, i) => [i + 1, minutes(places[i], p)]),
    })),
    times: reply('times', places => places.map(a => places.map(b => 60 * minutes(a, b)))),
  };
}
const find = (service, request = REQUEST, asking) => routeFinder(service).find(request, asking);
const stopsOf = ({routes: [route]}) => route.stops.map(s => s.id);

test('it asks for the road, the drive times, and the drive in the best order', async () => {
  const service = pretend();
  const {ok, routes} = await find(service);
  const [route] = routes;
  assert.deepEqual([ok, routes.length], [true, 1]);
  assert.deepEqual(service.asked, [
    ['road', 40, 41],
    ['times', 40, 40.5, 40.2, 40.8, 41],
    ['road', 40, 40.2, 40.5, 40.8, 41],
  ]);
  assert.deepEqual(route, {
    request: REQUEST,
    stops: [
      {id: '39003', miles: 1, minutes: 20},
      {id: '39001', miles: 2, minutes: 30},
      {id: '39005', miles: 3, minutes: 30},
    ],
    last: [4, 20],
    miles: 10,
    minutes: 100,
    straight: {line, miles: 70, minutes: 90},
    line,
  });
});
test('only the courthouses it is given can be stops, whatever the reason the others are left out', async () => {
  const service = pretend();
  assert.deepEqual(stopsOf(await find(service, {...REQUEST, among: [far, high]})), ['39005']);
  assert.deepEqual(service.asked, [
    ['road', 40, 41],
    ['road', 40, 40.8, 41], // one stop has only one order
  ]);
  const within = async miles => stopsOf(await find(pretend(), {...REQUEST, choose: near(miles)}));
  assert.deepEqual(await within(2), ['39001', '39005']);
  assert.deepEqual(await within(1), ['39001']);
});
test('a road that is known already is not asked for again, and one that is found is passed on', async () => {
  const straight = {line, miles: 70, minutes: 90};
  const service = pretend();
  const told = [];
  const onStraight = road => told.push(road);
  const {routes} = await find(service, REQUEST, {straight, onStraight});
  assert.deepEqual(
    service.asked.map(a => a[0]),
    ['times', 'road'],
  );
  assert.equal(routes[0].straight, straight);
  assert.deepEqual(told, []);
  await find(pretend(), REQUEST, {onStraight});
  assert.deepEqual(told, [straight], 'without the parts of the drive');
});
test('the same route again asks nothing, and another one does', async () => {
  const service = pretend();
  const finder = routeFinder(service);
  const straight = {line, miles: 70, minutes: 90};
  const first = await finder.find(REQUEST, {straight});
  const n = service.asked.length;
  // other courthouses to choose from, and the same ones come out
  const among = [low, middle, high];
  const again = await finder.find({...REQUEST, among}, {straight});
  assert.equal(service.asked.length, n);
  assert.deepEqual(again.routes[0].stops, first.routes[0].stops);
  assert.equal(again.routes[0].request.among, among, 'it answers what was asked this time');
  await finder.find({...REQUEST, choose: near(1)}, {straight});
  assert.equal(service.asked.length, n + 1);
  const north2 = town('Elsewhere', 41.01);
  await finder.find({...REQUEST, to: north2, choose: near(1)}, {straight});
  assert.equal(service.asked.length, n + 2, 'the same stop, and another end');
});
test('asked for all of them, it takes them however far they are, and needs no road first', async () => {
  const service = pretend();
  const told = [];
  const {routes} = await find(
    service,
    {...REQUEST, choose: {by: 'all'}},
    {onStraight: road => told.push(road)},
  );
  assert.deepEqual(stopsOf({routes}).toSorted(), ['39001', '39003', '39005', '39007']);
  assert.deepEqual(
    service.asked.map(a => a[0]),
    ['times', 'road'],
  );
  assert.equal(routes[0].straight, null, 'nobody asked for it');
  assert.deepEqual(told, []);
  const nobody = await find(service, {...REQUEST, among: [], choose: {by: 'all'}});
  assert.deepEqual(nobody, {ok: false, why: 'nothing close'});
});
test('without a courthouse close enough it says so', async () => {
  const service = pretend();
  const told = [];
  const found = await find(
    service,
    {...REQUEST, among: [far]},
    {onStraight: road => told.push(road)},
  );
  assert.deepEqual(found, {ok: false, why: 'nothing close'});
  assert.equal(service.asked.length, 1);
  assert.equal(told.length, 1, 'the road is still of use for a longer distance');
});
test('it says why the service had no answer, whichever question that was', async () => {
  for (const [answers, why] of [
    [['offline'], 'offline'],
    [[null, 'busy'], 'busy'],
    [[null, null, 'slow'], 'slow'],
  ])
    assert.deepEqual(await find(pretend(answers)), {ok: false, why});
  const service = pretend([null, null, 'slow']);
  const finder = routeFinder(service);
  await finder.find(REQUEST);
  assert.equal((await finder.find(REQUEST)).ok, true, 'a drive that failed is not kept');
});
test('once nobody wants it any more, nothing more is asked', async () => {
  for (const when of [0, 1, 2]) {
    let wanted = true;
    const answers = [null, null, null];
    answers[when] = () => (wanted = false);
    const service = pretend(answers);
    const told = [];
    const found = await find(service, REQUEST, {
      wanted: () => wanted,
      onStraight: road => told.push(road),
    });
    assert.deepEqual(found, {ok: false, why: 'dropped'}, `at question ${when + 1}`);
    assert.equal(service.asked.length, when + 1);
    assert.equal(told.length, 1, 'the road is still the road');
  }
});
test('nothing can change a route once it is made', async () => {
  const [route] = (await find(pretend())).routes;
  assert.throws(() => (route.miles = 5), TypeError);
  assert.throws(() => route.stops.push('one more'), TypeError);
});
test('a route turns into a trip that runs one way', async () => {
  const [route] = (await find(pretend())).routes;
  assert.deepEqual(tripFrom(route, 'South to North'), {
    id: CUSTOM,
    name: 'South to North',
    stops: [
      ['39003', 2, 30],
      ['39001', 3, 30],
      ['39005', 4, 20],
    ],
    way: {from: south, to: north, first: [1, 20], line},
  });
});

/* ---------- the most in the time there is ---------- */
// The drive from South to North takes 100 minutes here. Going over to the far one and back adds to
// that, and the other three are right on the way
const wide = (answers = []) => {
  const service = pretend(answers);
  const minutes = (a, b) => Math.hypot((a.lat - b.lat) * 100, (a.lng - b.lng) * 50);
  const {times} = service;
  service.times = async places => {
    const answer = await times(places);
    return typeof answer === 'string'
      ? answer
      : places.map(a => places.map(b => 60 * minutes(a, b)));
  };
  return service;
};
const inTime = (...extra) => ({...REQUEST, choose: {by: 'time', extra}});
test('asked for the most in the time there is, it answers with a route for each amount of time', async () => {
  const service = wide();
  const near = place('39009', [40.5, -83.4]); // about 8 minutes more
  const among = [middle, far, low, high, near];
  const {ok, routes} = await find(service, {...inTime(0, 30, 300), among});
  assert.equal(ok, true);
  assert.deepEqual(
    routes.map(r => r.stops.map(s => s.id).toSorted()),
    [
      ['39001'],
      ['39001', '39003', '39005', '39009'],
      ['39001', '39003', '39005', '39007', '39009'],
    ],
  );
  assert.deepEqual(
    routes.map(r => r.straight.minutes),
    [100, 100, 100],
    'so it can be said how much longer each one is',
  );
  assert.deepEqual(
    service.asked.map(a => a[0]),
    ['times', 'road', 'road', 'road'],
    'one question for the times, and one for each drive',
  );
  assert.equal(service.asked[0].length, 1 + 7, 'both ends and all five');
});
test('more time that brings nothing new gives no second route', async () => {
  const service = wide();
  const {routes} = await find(service, inTime(30, 40, 50));
  assert.deepEqual(
    routes.map(r => r.stops.length),
    [3],
  );
  assert.equal(service.asked.length, 2);
});
test('if nothing fits in the time, or there is nothing left, it says so', async () => {
  const none = {ok: false, why: 'nothing close'};
  const service = wide();
  assert.deepEqual(await find(service, {...inTime(30, 60), among: [far]}), none);
  assert.equal(service.asked.length, 1);
  assert.deepEqual(await find(service, {...inTime(30), among: []}), none);
  assert.equal(service.asked.length, 1, 'there is nothing to ask');
});
test('it keeps the routes it has if the service stops answering, and says why if there are none', async () => {
  const two = [middle, far];
  const ask = answers => find(wide(answers), {...inTime(10, 300), among: two});
  assert.deepEqual(await ask(['slow']), {ok: false, why: 'slow'});
  assert.deepEqual(await ask([null, 'offline']), {ok: false, why: 'offline'});
  const {ok, routes} = await ask([null, null, 'busy']);
  assert.deepEqual([ok, routes.length], [true, 1]);
});
test('once nobody wants those any more, nothing more is asked either', async () => {
  for (const when of [0, 1]) {
    let wanted = true;
    const answers = [null, null, null];
    answers[when] = () => (wanted = false);
    const service = wide(answers);
    const found = await find(
      service,
      {...inTime(10, 300), among: [middle, far]},
      {wanted: () => wanted},
    );
    assert.deepEqual(found, {ok: false, why: 'dropped'});
    assert.equal(service.asked.length, when + 1);
  }
});
test('the same ones again ask nothing, unless an answer was missing', async () => {
  const service = wide([null, null, 'busy']);
  const finder = routeFinder(service);
  const request = {...inTime(10, 300), among: [middle, far]};
  await finder.find(request);
  const n = service.asked.length;
  assert.equal((await finder.find(request)).routes.length, 2);
  assert.ok(service.asked.length > n, 'one drive was missing');
  const all = service.asked.length;
  const again = await finder.find({...request, among: [far, middle]});
  assert.equal(again.routes.length, 2);
  assert.equal(service.asked.length, all);
  await finder.find({...request, among: [middle]});
  assert.ok(service.asked.length > all, 'another one has been visited since');
});
test('an answer for the time there is, is no answer for all of them', async () => {
  const finder = routeFinder(wide());
  const among = [middle, far];
  assert.deepEqual(stopsOf(await finder.find({...inTime(10), among})), ['39001']);
  const all = await finder.find({...REQUEST, among, choose: {by: 'all'}});
  assert.deepEqual(stopsOf(all).toSorted(), ['39001', '39007']);
});
test('it never asks about more places at once than the service takes, and keeps the closest', async () => {
  const service = wide();
  const many = Array.from({length: 120}, (_, i) => place(`p-${i}`, [40.5, -83 - i / 50]));
  const {routes} = await find(service, {...inTime(30), among: many.toReversed()});
  assert.equal(service.asked[0].length - 1, 100);
  assert.ok(stopsOf({routes}).includes('p-0'));
});
