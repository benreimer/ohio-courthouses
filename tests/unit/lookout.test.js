// When the app looks for the phone by itself, to offer a check in. With a pretend phone and clock.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = () => import('../../app/near/lookout.ts');
const SPOT = {lat: 40, lng: -83, within: 0.01};
const MINUTE = 60_000;
async function setup({checkIn = true, answers = [SPOT], leave = 'prompt'} = {}) {
  const {lookout} = await load();
  const now = {checkIn, here: null};
  const log = [];
  const phone = {time: 1e12, leave, answers: [...answers]};
  const shared = {
    get: () => now,
    offerCheckIn(on) {
      now.checkIn = on;
      log.push(on ? 'on' : 'off');
    },
    foundAt(spot) {
      now.here = spot && {id: '39001', at: phone.time};
      log.push(spot ? 'found' : 'gone');
    },
  };
  const out = lookout(shared, {
    clock: () => phone.time,
    permission: async () => phone.leave,
    async whereAmI() {
      log.push('looks');
      return phone.answers.length > 1 ? phone.answers.shift() : phone.answers[0];
    },
  });
  const since = () => log.splice(0);
  return {out, now, phone, since};
}
test('with the switch off, the app never looks by itself', async () => {
  const {out, since} = await setup({checkIn: false});
  await out.back();
  assert.deepEqual(since(), []);
});
test('with it on, the app looks when it is opened and when someone comes back', async () => {
  const {out, phone, since} = await setup();
  await out.back();
  assert.deepEqual(since(), ['looks', 'found']);
  phone.time += MINUTE / 2;
  await out.back();
  assert.deepEqual(since(), [], 'not again within a minute');
  phone.time += MINUTE;
  await out.back();
  assert.deepEqual(since(), ['looks', 'found']);
});
test('a phone that says no is not asked again until the app is opened anew', async () => {
  const {out, phone, since} = await setup({answers: ['refused']});
  await out.back();
  assert.deepEqual(since(), ['looks']);
  phone.time += 5 * MINUTE;
  await out.back();
  assert.deepEqual(since(), []);
  const blocked = await setup({leave: 'denied'});
  await blocked.out.back();
  assert.deepEqual(blocked.since(), [], 'nor if it says no beforehand');
  const lost = await setup({answers: ['lost', SPOT]});
  await lost.out.back();
  lost.phone.time += 5 * MINUTE;
  await lost.out.back();
  assert.deepEqual(lost.since(), ['looks', 'looks', 'found'], 'not finding it is no refusal');
});
test('an offer ends once it is a quarter of an hour old, or the phone is far away', async () => {
  const {out, phone, since, now} = await setup({answers: [SPOT, 'lost', 'far']});
  await out.back();
  phone.time += 5 * MINUTE;
  await out.back();
  assert.deepEqual(since(), ['looks', 'found', 'looks']);
  assert.ok(now.here, 'not finding the phone says nothing about where it is');
  phone.time += 11 * MINUTE;
  await out.back();
  assert.deepEqual(since(), ['gone', 'looks', 'gone']);
});
test('turning it on looks at once, and answers with why it did not work', async () => {
  const {out, now, since} = await setup({checkIn: false});
  assert.equal(await out.turn(true), null);
  assert.deepEqual(since(), ['on', 'looks', 'found']);
  assert.equal(await out.turn(false), null);
  assert.deepEqual(since(), ['off']);
  assert.equal(now.checkIn, false);
  for (const [why, on] of [
    ['refused', false], // it could never work
    ['none', false],
    ['far', true],
    ['lost', true],
    ['slow', true],
  ]) {
    const s = await setup({checkIn: false, answers: [why]});
    assert.equal(await s.out.turn(true), why);
    assert.equal(s.now.checkIn, on, why);
  }
});
test('after a no, turning it on again asks again', async () => {
  const {out, phone, now, since} = await setup({checkIn: false, answers: ['refused', SPOT]});
  await out.turn(true);
  await out.turn(true);
  assert.deepEqual(since(), ['on', 'looks', 'off', 'on', 'looks', 'found']);
  phone.time += 2 * MINUTE;
  await out.back();
  assert.deepEqual([now.checkIn, since()], [true, ['looks', 'found']]);
});
