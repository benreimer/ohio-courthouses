// Which courthouse you are at, and what is said about it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {by, north, realSites, sites, visit} from './made-up.js';
const load = () => import('../../app/near/checkIn.ts');
const spot = ([lat, lng], within = 0.01) => ({lat, lng, within});
// the made-up ones all have their courthouse in the same place
const apart = sites.map((c, i) => ({...c, main: {...c.main, at: north([40, -83], i * 30)}}));

test('you are at a courthouse within a quarter of a mile of it, and not beyond', async () => {
  const {placeAt} = await load();
  const [adams, delaware] = apart;
  assert.equal(placeAt(apart, spot(adams.main.at)), adams.id);
  assert.equal(placeAt(apart, spot(north(delaware.main.at, 0.24))), delaware.id);
  assert.equal(placeAt(apart, spot(north(delaware.main.at, -0.24))), delaware.id);
  assert.equal(placeAt(apart, spot(north(delaware.main.at, 0.26))), null);
  assert.equal(placeAt(apart, spot(north(delaware.main.at, 15))), null);
  assert.equal(placeAt([], spot([40, -83])), null, 'before the map has loaded');
});
test('of two places in reach, you are at the closest one', async () => {
  const {placeAt} = await load();
  const [adams] = apart;
  const house = {...adams, id: 'oh-test-house', main: {...adams.main, at: north([40, -83], 0.11)}};
  for (const all of [
    [adams, house],
    [house, adams],
  ]) {
    assert.equal(placeAt(all, spot([40, -83])), adams.id);
    assert.equal(placeAt(all, spot(house.main.at)), house.id);
    assert.equal(placeAt(all, spot(north([40, -83], 0.3))), house.id, 'only one is in reach');
  }
});
test('a phone that only knows roughly where it is can be anywhere, so it is at none', async () => {
  const {placeAt} = await load();
  const at = apart[0].main.at;
  assert.equal(placeAt(apart, spot(at, 0.2)), apart[0].id);
  // with Precise Location off, an iPhone is off by a mile or more
  for (const within of [0.3, 2, Infinity, NaN])
    assert.equal(placeAt(apart, spot(at, within)), null, String(within));
});
test('every real place is found at its own position, and no two courthouses are in reach of one spot', async () => {
  const {placeAt, CLOSE} = await load();
  const {milesBetween} = await import('../../app/places/distance.ts');
  const all = realSites();
  assert.equal(CLOSE, 0.25);
  for (const c of all) {
    assert.equal(placeAt(all, spot(c.main.at)), c.id, c.county);
    for (const other of all)
      if (other !== c && [c, other].every(s => s.on[0] === 'courthouse'))
        assert.ok(milesBetween(...c.main.at, ...other.main.at) > 2 * CLOSE, `${c.county}`);
  }
});
test('a visit is offered there, until you have one of your own', async () => {
  const {offerOf} = await load();
  const here = {id: '39001', at: 1};
  const say = o => offerOf({checkIn: true, here, visits: new Map(), byId: by, ...o})?.county;
  assert.equal(say({}), 'Adams');
  assert.equal(say({here: null}), undefined);
  assert.equal(say({checkIn: false}), undefined, 'it is turned off');
  assert.equal(say({visits: new Map([['39001', visit('2026-01-02')]])}), undefined);
  assert.equal(say({visits: new Map([['39041', visit('2026-01-02')]])}), 'Adams');
  assert.equal(say({byId: new Map()}), undefined, 'before the map has loaded');
});
test('why the phone could not be found, and what the switch does then', async () => {
  const {notFoundNow} = await import('../../app/near/checkInView.ts');
  const again = 'The app looks again each time you come back to it.';
  assert.deepEqual(
    Object.fromEntries(['refused', 'none', 'far', 'slow', 'lost'].map(w => [w, notFoundNow(w)])),
    {
      refused:
        "The phone didn't allow it. Check Location Services in the phone's settings, or keep marking visits yourself.",
      none: "This browser can't read your location. You can still mark visits yourself.",
      far: `You're a long way from Ohio. ${again}`,
      slow: `The phone couldn't find you this time. ${again}`,
      lost: `The phone couldn't find you this time. ${again}`,
    },
  );
});
