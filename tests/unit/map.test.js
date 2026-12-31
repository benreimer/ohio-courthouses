// The map's sums: where each place goes, and what part of the map is in view.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const load = () => import('../../app/mapView.ts');
const read = f => JSON.parse(fs.readFileSync(new URL('../../app/' + f, import.meta.url)));
const site = new Map(read('courthouses.json').map(s => [s.fips, s]));
const counties = read('counties.json').map(c => ({...c, ...site.get(c.fips)}));
const close = (a, b, by = 0.01, why) =>
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= by, `${why ?? ''} ${a} is not ${b}`));
const H = 1086;

test('Ohio fills the map, north up, and every place can be read back', async () => {
  const {chart, W} = await load();
  const ohio = chart(counties);
  assert.equal(W, 1000);
  assert.equal(ohio.H, H);
  assert.equal(ohio.shapes.length, 88);
  const xy = ohio.shapes.flatMap(s =>
    [...s.outline.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(m => [+m[1], +m[2]]),
  );
  const xs = xy.map(p => p[0]);
  const ys = xy.map(p => p[1]);
  close(
    [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    [6, 994, 6, H - 6],
    0.6,
  );
  const at = f => ohio.shapes.find(s => s.id === f);
  assert.ok(at('39095').dot[1] < at('39049').dot[1], 'Toledo is north of Columbus');
  assert.ok(at('39049').dot[0] < at('39035').dot[0], 'Cleveland is east of Columbus');
  const [lat, lng] = ohio.toPlace(...ohio.toMap(39.9612, -82.9988));
  close([lat, lng], [39.9612, -82.9988], 1e-9);
  assert.equal(at('39049').name, 'Franklin');
  assert.match(at('39049').outline, /^M.*Z$/);
});
test('the view never leaves the map, and never zooms too far', async () => {
  const {HOME, zoomed, shifted} = await load();
  assert.deepEqual(HOME, {k: 1, x: 0, y: 0});
  assert.deepEqual(shifted(HOME, 50, -50, H), HOME);
  const two = zoomed(HOME, 2, [500, 500], H);
  close([two.k, two.x, two.y], [2, -500, -500]);
  close(
    [shifted(two, 9999, 9999, H).x, shifted(two, -9999, -9999, H).x, shifted(two, 0, -9999, H).y],
    [0, -1000, -H],
  );
  assert.equal(zoomed(two, 100, [500, 500], H).k, 8);
  assert.deepEqual(zoomed(two, 0.1, [500, 500], H), HOME);
  const at = [300, 700];
  const v = zoomed(two, 3, at, H);
  const under = u => [(at[0] - u.x) / u.k, (at[1] - u.y) / u.k];
  close(under(v), under(two), 1e-9, 'what was under the finger stays there');
});
test('two fingers: spreading them zooms, moving them together slides', async () => {
  const {zoomed, HOME, pinched} = await load();
  const start = zoomed(HOME, 2, [500, 500], H);
  const wider = pinched(
    start,
    [
      [400, 500],
      [600, 500],
    ],
    [
      [300, 500],
      [700, 500],
    ],
    H,
  );
  close([wider.k, wider.x, wider.y], [4, -1500, -1500]);
  const slid = pinched(
    start,
    [
      [400, 500],
      [600, 500],
    ],
    [
      [430, 520],
      [630, 520],
    ],
    H,
  );
  close([slid.k, slid.x, slid.y], [2, -470, -480]);
  assert.equal(
    pinched(
      start,
      [
        [500, 500],
        [503, 500],
      ],
      [
        [400, 500],
        [600, 500],
      ],
      H,
    ),
    start,
    'too close together to tell',
  );
});
test('the circle has the distance as its radius, and the map zooms to the part of it in Ohio', async () => {
  const {chart, circle, fitted, HOME} = await load();
  const {milesBetween} = await import('../../app/distance.ts');
  const ohio = chart(counties);
  const near = {on: true, miles: 50, lat: 39.9612, lng: -82.9988};
  const ring = circle(ohio, near);
  assert.equal(ring.length, 72);
  for (const p of ring)
    close([milesBetween(near.lat, near.lng, ...ohio.toPlace(...p))], [50], 0.05);
  const v = fitted(ring, H);
  assert.ok(v.k > 2 && v.k < 3);
  for (const [x, y] of ring)
    assert.ok(
      x * v.k + v.x >= 0 && x * v.k + v.x <= 1000 && y * v.k + v.y >= 0 && y * v.k + v.y <= H,
      'all of it is in view',
    );
  assert.deepEqual(fitted([], H), HOME);
  assert.deepEqual(fitted(circle(ohio, {...near, miles: 300}), H), HOME);
  assert.equal(fitted(circle(ohio, {...near, miles: 1}), H).k, 8);
  assert.deepEqual(
    fitted(
      [
        [2000, 10],
        [2100, 90],
      ],
      H,
    ),
    HOME,
    'none of it is in Ohio',
  );
});
test("a name sits above its courthouse's dot, above the starting point if that is in the way, and in the middle when there is no dot", async () => {
  const {nameSpot} = await load();
  const shape = {id: 'a', name: 'A', outline: '', middle: [100, 200], dot: [110, 220]};
  assert.deepEqual(nameSpot(shape, false, null, 1), [100, 200]);
  assert.deepEqual(nameSpot(shape, true, [500, 500], 1), [110, 205]);
  assert.deepEqual(nameSpot(shape, true, [120, 215], 1), [110, 197]);
  assert.deepEqual(
    nameSpot(shape, true, [500, 500], 3),
    [110, 215],
    'closer to the dot when zoomed in',
  );
});
test('a name moves up a little more when its dot has a number in it', async () => {
  const {nameSpot} = await load();
  const shape = {id: 'a', name: 'A', outline: '', middle: [100, 200], dot: [110, 220]};
  assert.deepEqual(nameSpot(shape, true, null, 1, 20), [110, 200]);
  assert.deepEqual(nameSpot(shape, true, null, 2, 20), [110, 210]);
  assert.deepEqual(nameSpot(shape, false, null, 1, 20), [100, 200]);
});
test('the view keeps every point out of a corner, zooming out no more than it has to', async () => {
  const {fitted} = await load();
  const corner = [150, 270];
  const at = (v, [x, y]) => [x * v.k + v.x, y * v.k + v.y];
  const free = (v, points) =>
    points.every(p => {
      const [x, y] = at(v, p);
      return (
        x >= 0 && x <= 1000 && y >= 0 && y <= H && !(x > 1000 - corner[0] && y > H - corner[1])
      );
    });
  const points = [
    [600, 60],
    [930, 80],
    [976, 480],
    [560, 470],
  ];
  const plain = fitted(points, H);
  const clear = fitted(points, H, corner);
  assert.equal(free(plain, points), false, 'one is in the corner');
  assert.equal(free(clear, points), true);
  assert.ok(clear.k < plain.k && clear.k > 1.5, `${clear.k}`);
  const easy = [
    [100, 100],
    [300, 100],
    [100, 300],
  ];
  assert.deepEqual(fitted(easy, H, corner), fitted(easy, H), 'nothing in the way, nothing changes');
  assert.deepEqual(fitted([], H, corner), fitted([], H));
  const whole = fitted(
    [
      [10, 10],
      [990, H - 10],
    ],
    H,
    corner,
  );
  assert.equal(whole.k, 1, 'when it cannot be avoided, the whole map');
});
test('the fill says who has been, and its color which friend', async () => {
  const {fillOf} = await load();
  const seen = {visitedOn: '2026-01-02'};
  const [sam, kit] = [
    {name: 'Sam', color: 'gold'},
    {name: 'Kit', color: 'pink'},
  ];
  const fill = (visit, ...friends) => fillOf({visit, friends});
  assert.deepEqual(fill(null), {look: '', stripes: '', number: ''});
  assert.deepEqual(fill(seen), {look: 'lit', stripes: '', number: ''});
  assert.deepEqual(fill(null, kit), {look: 'pal pink', stripes: '', number: ''});
  assert.deepEqual(fill(seen, sam), {look: 'both gold', stripes: 'gold', number: ''});
  assert.deepEqual(fill(null, sam, kit), {look: 'pal several', stripes: '', number: '2'});
  assert.deepEqual(fill(seen, sam, kit, sam), {
    look: 'both several',
    stripes: 'several',
    number: '3',
  });
});
test("the number of friends takes the dot's place, or sits below the name, or alone in the middle", async () => {
  const {friendsSpot, nameSpot} = await load();
  const shape = {id: 'a', name: 'A', outline: '', middle: [100, 200], dot: [110, 220]};
  assert.deepEqual(friendsSpot(shape, {dotted: true, named: true}, 1), [110, 220]);
  assert.deepEqual(friendsSpot(shape, {dotted: false, named: false}, 1), [100, 200]);
  for (const u of [1, 4]) {
    const [x, y] = friendsSpot(shape, {dotted: false, named: true}, u);
    const [nameX, nameY] = nameSpot(shape, false, null, u, undefined, true);
    assert.equal(x, nameX);
    assert.ok((y - nameY) * u > 16 && (y - nameY) * u < 20, 'close, and not touching');
    assert.ok(nameY < 200 && y > 200, 'the two are in the middle together');
  }
});
test('the letter at an end of a road is beside it, on the side where there is room', async () => {
  const {markSpot, onEdge, W} = await load();
  assert.deepEqual(markSpot([500, 300], 1), [520, 300]);
  assert.deepEqual(markSpot([500, 300], 4), [505, 300], 'as far on the screen when zoomed in');
  assert.deepEqual(markSpot([W - 10, 300], 1), [W - 30, 300]);
  assert.deepEqual(markSpot([W - 30, 300], 4), [W - 25, 300], 'zoomed in, there is room again');
  // for a place that is off the map
  assert.deepEqual(onEdge([-200, 300], H), [0, 300]);
  assert.deepEqual(onEdge([W + 50, H + 50], H), [W, H]);
  assert.deepEqual(onEdge([10, 20], H), [10, 20]);
});
test('an end that is off the map is marked where the road leaves it', async () => {
  const {roadEnd} = await load();
  const road = [
    [-300, 500],
    [-20, 410],
    [30, 400],
    [300, 300],
  ];
  assert.deepEqual(roadEnd([-300, 500], road, H), [0, 406], 'between two of its points');
  assert.deepEqual(roadEnd([300, 300], road.toReversed(), H), [300, 300], 'the other end is on it');
  assert.deepEqual(roadEnd([-300, 500], [], H), [0, 500], 'no road yet');
  const outside = road.slice(0, 2);
  assert.deepEqual(roadEnd([-300, 500], outside, H), [0, 500], 'a road that never comes near');
});
