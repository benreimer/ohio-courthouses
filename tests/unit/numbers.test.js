// Your numbers and badges are worked out from the visits, and nothing of them is saved.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {realSites, visit} from './made-up.js';
const numbers = () => import('../../app/numbers/numbers.ts');
const badges = () => import('../../app/numbers/badges.ts');
const sites = realSites();
const trips = JSON.parse(fs.readFileSync(new URL('../../app/public/trips.json', import.meta.url)));
const idOf = county => sites.find(s => s.county === county).id;
// {county: day}
const been = o => new Map(Object.entries(o).map(([county, day]) => [idOf(county), visit(day)]));
const some = (n, day = '2026-03-01') => new Map(sites.slice(0, n).map(s => [s.id, visit(day)]));
const all = (visits, more = {}) => ({
  sites,
  list: 'courthouse',
  drives: new Map(),
  trips,
  visits,
  ...more,
});
const find = async (id, visits, more) => {
  const {badgesOf} = await badges();
  return badgesOf(all(visits, more)).find(b => b.id === id);
};

test('the five groups have every courthouse once, and the trip around all of Ohio is not a region', async () => {
  const {numbersOf} = await numbers();
  const {groups, visited, total} = numbersOf(
    all(been({Franklin: '2026-05-01', Lucas: '2026-05-02'})),
  );
  assert.deepEqual(
    groups.map(r => [r.name, r.seen, r.all]),
    [
      ['Central Ohio', 1, 14],
      ['Northeast Ohio', 0, 19],
      ['Northwest Ohio', 1, 20],
      ['Southeast Ohio', 0, 18],
      ['Southwest Ohio', 0, 17],
    ],
  );
  assert.deepEqual([visited, total], [2, 88]);
});
test('visits count in their year, newest first, and a year without any is left out', async () => {
  const {numbersOf} = await numbers();
  const {years} = numbersOf(
    all(been({Adams: '2023-12-31', Allen: '2026-01-01', Ashland: '2026-08-09'})),
  );
  assert.deepEqual(years, [
    {year: '2026', visits: 2},
    {year: '2023', visits: 1},
  ]);
});
test('the busiest day, and the first and the last one, with who was visited', async () => {
  const {numbersOf} = await numbers();
  const n = numbersOf(
    all(
      been({
        Adams: '2026-05-02',
        Brown: '2026-05-02',
        Clark: '2026-05-02',
        Allen: '2025-04-01',
        Darke: '2026-06-01',
        Erie: '2026-06-01',
      }),
    ),
  );
  assert.deepEqual(n.busiest, {day: '2026-05-02', names: ['Adams', 'Brown', 'Clark']});
  assert.deepEqual(n.first, {day: '2025-04-01', names: ['Allen']});
  assert.deepEqual(n.latest, {day: '2026-06-01', names: ['Darke', 'Erie']});
});
test('of two days that are just as busy, the first one counts', async () => {
  const {numbersOf} = await numbers();
  const n = numbersOf(
    all(been({Erie: '2026-06-01', Darke: '2026-06-01', Adams: '2026-05-02', Brown: '2026-05-02'})),
  );
  assert.equal(n.busiest.day, '2026-05-02');
});
test('the oldest and the newest courthouse so far, where a range counts from its last year', async () => {
  const {numbersOf, yearBuilt} = await numbers();
  const n = numbersOf(
    all(been({Ashtabula: '2026-05-02', Adams: '2026-05-02', Seneca: '2026-05-03'})),
  );
  assert.deepEqual(n.oldest, {year: 1837, name: 'Ashtabula'});
  assert.deepEqual(n.newest, {year: 2018, name: 'Seneca'});
  assert.equal(yearBuilt({built: '1885–1889'}), 1889);
  assert.equal(yearBuilt({built: '1911'}), 1911);
  assert.equal(yearBuilt({}), null);
  for (const s of sites.filter(s => s.on[0] === 'courthouse'))
    assert.ok(yearBuilt(s.main) > 1800, s.county);
});
test('with no visits there is nothing to show but the groups', async () => {
  const {numbersOf} = await numbers();
  const n = numbersOf(all(new Map()));
  assert.deepEqual(
    [n.visited, n.years, n.busiest, n.first, n.latest, n.oldest, n.newest],
    [0, [], null, null, null, null, null],
  );
});
test('a second building, or a place the app no longer has, is never counted', async () => {
  const {numbersOf} = await numbers();
  const visits = been({Delaware: '2026-05-01'});
  visits.set('39041-2', visit('2026-05-01'));
  visits.set('oh-gone', visit('2020-05-01'));
  const n = numbersOf(all(visits));
  assert.deepEqual([n.visited, n.years.length, n.busiest.names.length], [1, 1, 1]);
});

test('there are 16 badges, each with an ID of its own', async () => {
  const {badgesOf} = await badges();
  const ids = badgesOf(all(new Map())).map(b => b.id);
  assert.deepEqual(ids, [
    'first',
    'ten',
    'quarter',
    'half',
    'three-quarters',
    'all',
    'central-ohio',
    'northeast-ohio',
    'northwest-ohio',
    'southeast-ohio',
    'southwest-ohio',
    'one-day',
    'edges',
    'before-1850',
    'since-1950',
    'photos',
  ]);
});
test('a count is earned on the day of the visit that reached it, whatever order they were typed in', async () => {
  const visits = new Map(
    sites.slice(0, 12).map((s, i) => [s.id, visit(`2026-04-${String(28 - i).padStart(2, '0')}`)]),
  );
  // the days are April 17 to 28, and the tenth of them is the 26th
  assert.deepEqual((({got, of, on}) => ({got, of, on}))(await find('ten', visits)), {
    got: 12,
    of: 10,
    on: '2026-04-26',
  });
  assert.equal((await find('first', visits)).on, '2026-04-17');
});
for (const [id, of] of [
  ['first', 1],
  ['ten', 10],
  ['quarter', 22],
  ['half', 44],
  ['three-quarters', 66],
  ['all', 88],
])
  test(`${id}: not at ${of - 1}, and yes at ${of}`, async () => {
    const short = await find(id, some(of - 1));
    assert.deepEqual([short.on, short.got, short.of], ['', of - 1, of]);
    assert.equal((await find(id, some(of))).on, '2026-03-01');
  });
test('a region is earned with the last of its courthouses, and says how many are left until then', async () => {
  const region = trips.find(t => t.name === 'Central Ohio').stops.map(s => s[0]);
  const visits = new Map(
    region.map((id, i) => [id, visit(`2026-05-${String(i + 1).padStart(2, '0')}`)]),
  );
  const full = await find('central-ohio', visits);
  assert.deepEqual([full.got, full.of, full.on], [14, 14, '2026-05-14']);
  visits.delete(region[3]);
  const short = await find('central-ohio', visits);
  assert.deepEqual([short.got, short.on], [13, '']);
  assert.equal((await find('northeast-ohio', visits)).got, 0);
});
test('without the trips there are no groups, and the other badges still work', async () => {
  const {badgesOf} = await badges();
  assert.equal(badgesOf(all(some(1), {trips: []})).length, 11);
  const {numbersOf} = await numbers();
  assert.deepEqual(numbersOf(all(some(1), {trips: []})).groups, []);
});
test('five in one day: the first day it happened, or else the best so far', async () => {
  const days = (...n) =>
    new Map(
      n
        .flatMap((count, d) => Array.from({length: count}, () => `2026-07-0${d + 1}`))
        .map((day, i) => [sites[i].id, visit(day)]),
    );
  const short = await find('one-day', days(1, 4, 2));
  assert.deepEqual([short.got, short.on], [4, '']);
  const got = await find('one-day', days(1, 5, 7));
  assert.deepEqual([got.on, got.got], ['2026-07-02', 5], 'a better day later does not move it');
});
test('the four edges of Ohio, the oldest and the newest ones, and who is left of them', async () => {
  const none = new Map();
  assert.deepEqual((await find('edges', none)).left, [
    'Ashtabula',
    'Jefferson',
    'Lawrence',
    'Preble',
  ]);
  assert.deepEqual((await find('before-1850', none)).left, [
    'Ashtabula',
    'Highland',
    'Medina',
    'Meigs',
    'Sandusky',
  ]);
  assert.deepEqual((await find('since-1950', none)).left, [
    'Champaign',
    'Franklin',
    'Gallia',
    'Jackson',
    'Portage',
    'Richland',
    'Seneca',
  ]);
  const three = been({Ashtabula: '2026-01-02', Jefferson: '2026-01-03', Preble: '2026-01-09'});
  assert.deepEqual((await find('edges', three)).left, ['Lawrence']);
  three.set(idOf('Lawrence'), visit('2026-01-05'));
  const edges = await find('edges', three);
  assert.deepEqual([edges.on, edges.left], ['2026-01-09', []]);
});
test('photos: ten visits with at least one, however many each has', async () => {
  const withPhotos = n =>
    new Map(
      sites
        .slice(0, 30)
        .map((s, i) => [s.id, {...visit('2026-02-02'), photoIds: i < n ? ['a', 'b'] : []}]),
    );
  const short = await find('photos', withPhotos(9));
  assert.deepEqual([short.got, short.on], [9, '']);
  assert.equal((await find('photos', withPhotos(10))).on, '2026-02-02');
});
test('new badges are the ones there were not before, and a removed visit gives none', async () => {
  const {newBadges} = await badges();
  const ids = (now, before) => newBadges(all(now), before).map(b => b.id);
  assert.deepEqual(ids(some(1), new Map()), ['first']);
  assert.deepEqual(ids(some(9), some(8)), []);
  assert.deepEqual(ids(some(10), some(9)), ['ten']);
  assert.deepEqual(ids(some(9), some(10)), []);
  assert.deepEqual(ids(some(10), some(10)), []);
});
test('a made-up place that is not a courthouse changes no number and no badge', async () => {
  // the presidential sites would get numbers of their own
  const {numbersOf} = await numbers();
  const {badgesOf} = await badges();
  const house = {
    id: 'oh-test-house',
    on: ['presidential'],
    in: '39001',
    county: 'Adams',
    town: 'Manchester',
    main: {...sites[0].main, built: '1801', at: [44, -80]},
  };
  const visits = some(9);
  const more = new Map([...visits, [house.id, visit('1999-01-01')]]);
  assert.deepEqual(
    numbersOf({
      list: 'courthouse',
      drives: new Map(),
      sites: [...sites, house],
      trips,
      visits: more,
    }),
    numbersOf(all(visits)),
  );
  assert.deepEqual(
    badgesOf({sites: [...sites, house], trips, visits: more}),
    badgesOf(all(visits)),
  );
});
