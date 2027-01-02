// Trips someone has saved: what is written down, what counts since then, which ones from the phone
// still make sense, and the words.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {by, loop, saved, sites, visit} from './made-up.js';
const load = () => import('../../app/trips/savedTrips.ts');
const words = () => import('../../app/trips/savedTripsView.ts');
const rules = () => import('../../app/trips/trips.ts');
const view = () => import('../../app/trips/tripView.ts');
const places = () => import('../../app/places/places.ts');
const placed = async (visits = {}, more = {}) =>
  (await places()).placesOf({
    list: 'courthouse',
    sites,
    visits: new Map(Object.entries(visits).map(([id, day]) => [id, visit(day)])),
    friends: new Map(),
    goal: 'mine',
    ...more,
  });
const line = async (visits, trip = saved(), more) =>
  (await words()).progress((await view()).stopsOn(trip, await placed(visits, more)), trip);
const noon = new Date(2026, 0, 5, 12);

test('saving a trip makes a copy with a name, a start and the moment', async () => {
  const {newSavedTrip} = await load();
  const t = newSavedTrip(
    {trip: loop, from: '39161', name: 'Spring loop', places: await placed()},
    noon,
  );
  assert.match(t.id, /^t-[0-9a-f]{12}$/);
  assert.deepEqual(
    {...t, id: ''},
    {
      ...loop,
      id: '',
      name: 'Spring loop',
      from: '39161',
      savedAt: noon.toISOString(),
      updatedAt: noon.toISOString(),
      already: [],
    },
  );
  assert.equal(loop.name, 'Test loop', 'the one it came from is as it was');
  assert.equal(
    newSavedTrip({trip: {...loop, days: 8}, from: '39001', name: 'All', places: []}).days,
    8,
  );
});
test('a saved trip starts where its person chose, and a pre-built one at its first stop', async () => {
  const {stopsOf, cleanTrip, everyTrip, tripOf} = await rules();
  const own = saved({from: '39041'});
  const all = {trips: [loop], savedTrips: new Map([[own.id, own]])};
  assert.deepEqual(
    stopsOf(own).map(s => s.id),
    ['39041', '39001', '39161'],
  );
  assert.equal(stopsOf(loop)[0].id, '39001');
  assert.equal(stopsOf(own, '39161')[0].id, '39161');
  assert.deepEqual(everyTrip(all), [loop, own]);
  assert.equal(tripOf(all, own.id), own);
  assert.equal(tripOf(all, loop.id), loop);
  assert.equal(tripOf(all, 't-ffffffffffff'), undefined);
  assert.deepEqual(cleanTrip({id: own.id}, everyTrip(all)), {id: own.id, from: '39041'});
  assert.deepEqual(cleanTrip({id: own.id, from: '39161'}, everyTrip(all)), {
    id: own.id,
    from: '39161',
  });
  assert.equal(cleanTrip({id: own.id}, [loop]), null, 'removed since');
});
test('what counts since a trip was saved goes by the date of the visit', async () => {
  assert.equal(await line({39001: '2026-01-04'}), '1 of 3 visited, none since you saved it');
  assert.equal(
    await line({39001: '2026-01-04', 39161: '2026-01-05'}),
    '2 of 3 visited, 1 since you saved it',
    'the same day counts',
  );
  assert.equal(
    await line({39001: '2026-01-04', 39161: '2026-01-06', 39041: '2026-02-01'}),
    '3 of 3 visited, 2 since you saved it',
  );
  assert.equal(
    await line({39001: '2026-01-04', 39161: '2026-01-06'}),
    '2 of 3 visited, 1 since you saved it',
    'and goes down when a visit is removed',
  );
  assert.equal(await line({}), '0 of 3 visited', 'nothing to add');
});
test('a stop already visited that day, before the trip was saved, is not since', async () => {
  const {newSavedTrip} = await load();
  const today = {39161: '2026-01-05', 39001: '2026-01-02'};
  const t = newSavedTrip(
    {trip: loop, from: '39001', name: 'Spring loop', places: await placed(today)},
    noon,
  );
  assert.deepEqual(t.already, ['39161']);
  assert.equal(await line(today, t), '2 of 3 visited, none since you saved it');
  assert.equal(
    await line({...today, 39041: '2026-01-05'}, t),
    '3 of 3 visited, 1 since you saved it',
  );
  assert.deepEqual(
    newSavedTrip(
      {
        trip: {...loop, stops: loop.stops.slice(0, 1)},
        from: '39001',
        name: 'Short',
        places: await placed(today),
      },
      noon,
    ).already,
    [],
    'only stops of this trip',
  );
});
test("friends' visits count since then only when they count toward the goal", async () => {
  const friends = new Map([
    [
      'f-1',
      {
        id: 'f-1',
        name: 'Sam',
        owner: '',
        mergedAt: '',
        visits: {39161: {visitedOn: '2026-01-07', notes: '', photoIds: []}},
      },
    ],
  ]);
  assert.equal(
    await line({39001: '2026-01-02'}, saved(), {friends}),
    '1 of 3 visited, none since you saved it',
  );
  assert.equal(
    await line({39001: '2026-01-02'}, saved(), {friends, goal: 'all'}),
    '2 of 3 visited, 1 since you saved it',
  );
});
test('a saved trip comes back from the phone exactly as it was', async () => {
  const {cleanSavedTrips} = await load();
  const a = saved({already: ['39161']});
  const b = saved({id: 't-ba9876543210', days: 8});
  assert.deepEqual(
    [...cleanSavedTrips([a, b], by)],
    [
      [a.id, a],
      [b.id, b],
    ],
  );
});
test('one saved before 1.6.0 does not say when it changed: that is when it was saved', async () => {
  const {cleanSavedTrips} = await load();
  const {updatedAt: _, ...old} = saved();
  assert.deepEqual([...cleanSavedTrips([old], by).values()], [saved()]);
  assert.deepEqual([...cleanSavedTrips([saved({updatedAt: 'soon'})], by).values()], [saved()]);
});
test('which saved trips the last backup does not have as they are now', async () => {
  const {tripsNotKept} = await load();
  const all = (...list) => new Map(list.map((t, i) => [i, t]));
  const later = saved({updatedAt: '2026-01-07T15:00:00.000Z'});
  const left = (tripsBackup, ...list) => tripsNotKept({savedTrips: all(...list), tripsBackup});
  assert.equal(left('', saved(), later), 2, 'no backup has had any yet');
  assert.equal(left('2026-01-06T15:00:00.000Z', saved(), later), 1);
  assert.equal(left('2026-01-08T15:00:00.000Z', saved(), later), 0);
});
test('a damaged saved trip is skipped, and the rest still load', async () => {
  const {cleanSavedTrips} = await load();
  const good = saved();
  const kept = rows => [...cleanSavedTrips(rows, by).values()];
  const bad = [
    null,
    5,
    'Spring loop',
    {},
    [],
    saved({id: 'oh-loop-test'}),
    saved({id: undefined}),
    saved({name: ' '}),
    saved({name: 5}),
    saved({savedAt: 'yesterday'}),
    saved({hours: 3}),
    saved({hours: [1, 'x']}),
    saved({stops: []}),
    saved({stops: 'all'}),
    saved({
      stops: [
        ['39001', 60, 70],
        ['99999', 1, 2],
      ],
    }),
    saved({stops: [['39001', '60', 70]]}),
    saved({stops: [['39001', 60]]}),
    saved({stops: [['39001', NaN, 70]]}),
    saved({stops: [['39001', -1, 70]]}),
    saved({stops: [null]}),
  ];
  for (const x of bad) assert.deepEqual(kept([x, good]), [good], JSON.stringify(x));
  assert.deepEqual(kept([saved({from: '99999'})]), [saved()], 'an odd start: the first stop');
  assert.deepEqual(kept([saved({already: 'all'})]), [saved()]);
  assert.deepEqual(kept([saved({already: ['99999', 5, '39161']})])[0].already, ['39161']);
  assert.deepEqual(
    kept([saved({days: 'x', color: 'red'})]),
    [saved()],
    'and nothing it does not know',
  );
  assert.equal(kept([saved({name: '  Spring   loop '})])[0].name, 'Spring loop');
});
test('the name that is filled in is not one that is taken', async () => {
  const {suggestName} = await words();
  const given = (...names) =>
    suggestName(
      loop,
      names.map(name => ({name})),
      noon,
    );
  assert.equal(given(), 'Test loop, January 2026');
  assert.equal(given('Spring loop'), 'Test loop, January 2026');
  assert.equal(
    given('test loop, january 2026'),
    'Test loop, January 2026 (2)',
    'whatever the capitals',
  );
  assert.equal(
    given('Test loop, January 2026', 'Test loop, January 2026 (2)'),
    'Test loop, January 2026 (3)',
  );
});
test('your trips: the newest first, each with what comes next', async () => {
  const {newestFirst, upNext} = await words();
  const {stopsOn} = await view();
  const older = saved();
  const newer = saved({id: 't-ba9876543210', savedAt: '2026-01-06T15:00:00.000Z'});
  assert.deepEqual(newestFirst([older, newer]), [newer, older]);
  const next = async visits => upNext(stopsOn(older, await placed(visits)));
  assert.equal(await next({39001: '2026-01-02'}), 'Next stop: Van Wert County, Van Wert');
  assert.equal(
    await next({39001: '2026-01-02', 39161: '2026-01-02', 39041: '2026-01-02'}),
    'Every stop visited',
  );
});
test('what is said about saved trips', async () => {
  const w = await words();
  assert.equal(w.nameTaken('Spring loop'), 'You already have a trip called Spring loop.');
  assert.equal(w.removedTrip('Spring loop'), 'Removed Spring loop. Your visits are unchanged.');
  assert.equal(w.TRIP_SAVED, 'Saved. You can find it under Your trips.');
  assert.equal(
    w.IN_BACKUPS,
    'Saved trips go in your backups. If one starts or ends at your location or a spot on the map, the backup only names the closest town.',
  );
  assert.equal(w.tripNotSaved('gone'), "That trip isn't on this phone any more.");
  assert.match(w.tripNotSaved('full'), /out of storage/);
});
