// Finding a route: a request goes in, and a route or the reason why there is none comes out. With
// a pretend route service. The finder knows no form and no screen, so neither do these.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {routeFinder} from '../../app/routeFinder.ts';
import {CUSTOM, tripFrom} from '../../app/route.ts';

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
const stopsOf = ({route}) => route.stops.map(s => s.id);

test('it asks for the road, the drive times, and the drive in the best order', async () => {
  const service = pretend();
  const {ok, route} = await find(service);
  assert.equal(ok, true);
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
  const {route} = await find(service, REQUEST, {straight, onStraight});
  assert.deepEqual(
    service.asked.map(a => a[0]),
    ['times', 'road'],
  );
  assert.equal(route.straight, straight);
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
  assert.deepEqual(again.route.stops, first.route.stops);
  assert.equal(again.route.request.among, among, 'it answers what was asked this time');
  await finder.find({...REQUEST, choose: near(1)}, {straight});
  assert.equal(service.asked.length, n + 1);
  const north2 = town('Elsewhere', 41.01);
  await finder.find({...REQUEST, to: north2, choose: near(1)}, {straight});
  assert.equal(service.asked.length, n + 2, 'the same stop, and another end');
});
test('asked for all of them, it takes them however far they are, and needs no road first', async () => {
  const service = pretend();
  const told = [];
  const {route} = await find(
    service,
    {...REQUEST, choose: {by: 'all'}},
    {onStraight: road => told.push(road)},
  );
  assert.deepEqual(stopsOf({route}).toSorted(), ['39001', '39003', '39005', '39007']);
  assert.deepEqual(
    service.asked.map(a => a[0]),
    ['times', 'road'],
  );
  assert.equal(route.straight, null, 'nobody asked for it');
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
  const {route} = await find(pretend());
  assert.throws(() => (route.miles = 5), TypeError);
  assert.throws(() => route.stops.push('one more'), TypeError);
});
test('a route turns into a trip that runs one way', async () => {
  const {route} = await find(pretend());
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
