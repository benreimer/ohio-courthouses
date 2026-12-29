// Near me: asking the phone where it is, and what the panel says.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = () => import('../../app/nearView.ts'), find = async (...a) => (await import('../../app/location.ts')).findMe(...a), wait = ms => new Promise(ok => setTimeout(ok, ms));
const answers = (latitude, longitude) => ({getCurrentPosition: ok => setTimeout(() => ok({coords: {latitude, longitude}}), 1)}), refuses = code => ({getCurrentPosition: (ok, no) => setTimeout(() => no({code}), 1)});
const towns = [['Columbus', 39.9612, -82.9988], ['Findlay', 41.04, -83.65]], near = {on: true, miles: 50, lat: 39.96, lng: -83, label: 'where you are', gps: true, setAt: '2026-01-05T15:04:00.000Z'}, now = new Date('2026-01-07T12:00:00');
const place = (county, miles, been = false) => ({id: county, county, seat: '', visit: null, friends: [], been, miles});

test('where the phone is, to about three feet', async () => { assert.deepEqual(await find(answers(39.9612 + 3.4e-5, -82.9988 - 7.7e-5)), {lng: -82.99888, lat: 39.96123}); });
test('asks for a fresh and exact place', async () => { let asked; await find({getCurrentPosition: (ok, no, how) => { asked = how; ok({coords: {latitude: 40, longitude: -83}}); }}); assert.deepEqual(asked, {enableHighAccuracy: true, timeout: 12000, maximumAge: 0}); });
test('each way it can fail has its own words', async () => {
  await assert.rejects(find(undefined), {message: "This browser can't read your location. Type a town or tap the map."}); await assert.rejects(find(refuses(1)), /didn't allow it/); await assert.rejects(find(refuses(2)), /couldn't find where you are/); await assert.rejects(find(refuses(3)), /couldn't find where you are/);
  await assert.rejects(find(answers(28.5, -81.4)), /long way from Ohio/); await assert.rejects(find(answers(40, -70)), /long way from Ohio/); await assert.rejects(find({getCurrentPosition() {}}, 20), /didn't answer/);
});
test('an answer that comes too late is ignored', async () => { let late; const job = find({getCurrentPosition: ok => { late = ok; }}, 10); await assert.rejects(job, /didn't answer/); late({coords: {latitude: 40, longitude: -83}}); await wait(5); });

test('what was found, and what is left', async () => {
  const {foundLine} = await load(), say = (places, o = {}, ready = true) => foundLine({...near, ...o}, places, ready); assert.equal(foundLine({on: true, miles: 50}, [], true), '', 'no starting point yet');
  assert.equal(say([place('Adams', 60), place('Franklin', 3), place('Madison', 25)]), '2 courthouses within 50 miles of where you are, none visited yet.'); assert.equal(say([place('Franklin', 3, true), place('Madison', 25)]), '2 courthouses within 50 miles of where you are, 1 not visited.'); assert.equal(say([place('Franklin', 3, true), place('Madison', 25, true)]), '2 courthouses within 50 miles of where you are, all visited.');
  assert.equal(say([place('Franklin', .5, true)], {miles: 1}), '1 courthouse within 1 mile of where you are, already visited.'); assert.equal(say([place('Franklin', 3)], {}, false), '1 courthouse within 50 miles of where you are.', 'nothing is claimed before the visits have loaded');
  assert.equal(say([place('Adams', 60), place('Madison', 25.2)], {miles: 5, label: 'Lima'}), 'No courthouses within 5 miles of Lima. The closest is Madison County, 25 miles away.');
});
test('the hint: a problem first, then what to do, then where you were found', async () => {
  const {hintLine} = await load(), say = o => hintLine({near, towns, finding: false, snag: '', now, ...o}); assert.match(say({}), /^Near Columbus, found Jan 5 at \d+:\d\d [AP]M\.$/); assert.equal(say({snag: 'No.'}), 'No.'); assert.equal(say({finding: true}), ''); assert.equal(say({near: {on: true, miles: 50}}), 'Use your location, tap your spot on the map, or type a town.'); assert.equal(say({near: {...near, gps: false}}), ''); assert.equal(say({near: {...near, setAt: ''}}), 'Near Columbus.');
});
test('only a real move is worth moving the map for', async () => { const {moved} = await load(); assert.equal(moved(near, {lat: 39.961, lng: -83}), false); assert.equal(moved(near, {lat: 39.97, lng: -83}), true); assert.equal(moved({...near, gps: false}, {lat: 39.96, lng: -83}), true, 'it was a town before'); assert.equal(moved({on: true, miles: 50}, {lat: 39.96, lng: -83}), true); });
test('whether the starting point is still the one it was', async () => { const {sameStart} = await load(); assert.equal(sameStart(near, {...near, miles: 10}), true); for (const o of [{lat: 40}, {lng: -82}, {on: false}, {gps: false, label: 'Columbus'}]) assert.equal(sameStart(near, {...near, ...o}), false); });
