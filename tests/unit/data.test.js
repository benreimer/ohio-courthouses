// The county, courthouse and town lists that the app ships with.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fullAddress, severalLink} from '../../app/places/directions.ts';
import {milesBetween} from '../../app/places/distance.ts';
const read = f => JSON.parse(fs.readFileSync(new URL('../../app/public/' + f, import.meta.url)));
const counties = read('counties.json');
const sites = read('courthouses.json');
const towns = read('towns.json');
const site = new Map(sites.map(s => [s.fips, s]));
const inOhio = (lat, lng) => lat > 38.3 && lat < 42 && lng > -84.9 && lng < -80.5;
const inside = ([x, y], ring) =>
  ring.reduce((odd, [x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !odd : odd;
  }, false);

test('all 88 counties, once each, with a courthouse', () => {
  const codes = Array.from({length: 88}, (_, i) => String(39001 + i * 2));
  assert.deepEqual(
    counties.map(c => c.fips),
    codes,
  );
  assert.deepEqual(
    sites.map(c => c.fips),
    codes,
  );
  assert.equal(new Set(counties.map(c => c.county)).size, 88);
});
test('the number of counties the app counts toward is the number in the list, and every place in it is close enough to start from', async () => {
  const {OHIO} = await import('../../app/places/ohio.ts');
  const {isNearOhio} = await import('../../app/places/distance.ts');
  assert.equal(OHIO.counties, counties.length);
  for (const {
    main: {
      at: [lat, lng],
    },
  } of sites)
    assert.ok(isNearOhio({lat, lng}));
  for (const [n, lat, lng] of towns) assert.ok(isNearOhio({lat, lng}), n);
  for (const far of [
    {lat: 28.5, lng: -81.4},
    {lat: 40, lng: -74},
    {lat: 40, lng: -91},
    {lat: 46, lng: -83},
    {lat: '40', lng: -83},
    {},
  ])
    assert.equal(isNearOhio(far), false, JSON.stringify(far));
});
test('every building has a name and a full address', () => {
  for (const s of sites)
    for (const b of [s.main, ...(s.also || [])]) {
      assert.ok(b.name && b.street && b.city, s.fips);
      assert.match(b.zip, /^4[3-5]\d{3}$/, b.name);
      assert.ok(b.built || b.use, b.name);
    }
});
// Google Maps reads an address anew each time. On January 1, 2027 it took two of these for places
// a mile or more away on one try, and not on the next. With the ID there is nothing to read
test('every building has the ID that Google Maps knows it by', () => {
  const all = sites.flatMap(s => [s.main, ...(s.also ?? [])]);
  for (const b of all) assert.match(b.google ?? '', /^ChIJ[\w-]{23}$/, fullAddress(b));
  // two at one address share it, and no others do
  const addresses = new Map(all.map(b => [b.google, fullAddress(b)]));
  for (const b of all) assert.equal(addresses.get(b.google), fullAddress(b));
  assert.equal(addresses.size, new Set(all.map(fullAddress)).size);
});
test('a link to ten courthouses is short enough for Google Maps, also with the longest addresses', () => {
  const long = b => encodeURIComponent(fullAddress(b)).length;
  const ten = sites
    .map(s => s.main)
    .sort((a, b) => long(b) - long(a))
    .slice(0, 10);
  const {href} = severalLink('google', ten, null);
  assert.match(href, /destination_place_id=.*waypoint_place_ids=/);
  assert.ok(href.length < 2048, `${href.length} letters`);
});
test('Guernsey is on Wheeling Ave, as the state writes it, and not on E Wheeling Ave', () => {
  // Google Maps took the other one for a place 0.4 miles to the east
  const at = counties.find(c => c.county === 'Guernsey').fips;
  assert.equal(site.get(at).main.street, '801 Wheeling Ave');
});
test('Jackson is on Main St, where the courthouse is, and not at that number on E Main St', () => {
  // the numbers start again there, and the two are 0.4 miles apart, too far to check in
  const at = counties.find(c => c.county === 'Jackson').fips;
  assert.ok(milesBetween(...site.get(at).main.at, 39.05177, -82.63659) < 0.05);
});
test('every courthouse is in its own county', () => {
  for (const c of counties) {
    const [lat, lng] = site.get(c.fips).main.at;
    assert.ok(inOhio(lat, lng), c.county);
    // the outlines are simplified, so a courthouse near the county line may sit just outside
    assert.ok(
      c.rings.some(
        r => inside([lng, lat], r) || r.some(([x, y]) => milesBetween(lat, lng, y, x) < 3),
      ),
      `${c.county} courthouse is outside the county`,
    );
  }
});
test('every county has an outline and a place for its name', () => {
  for (const c of counties) {
    assert.ok(
      c.rings.length &&
        c.rings.every(
          r => r.length >= 3 && r.every(([x, y]) => milesBetween(40.2, -82.7, y, x) < 200),
        ),
      c.county,
    );
    assert.ok(inOhio(c.center[1], c.center[0]), c.county);
  }
});
test('the 13 counties with a second building have just one', () => {
  assert.deepEqual(
    sites.filter(s => s.also).map(s => s.also.length),
    Array(13).fill(1),
  );
});
test('the cities around Ohio are outside it, close enough to start from, and say which state', async () => {
  const {AROUND} = await import('../../app/places/ohio.ts');
  const {isNearOhio} = await import('../../app/places/distance.ts');
  const ohio = counties.flatMap(c => c.rings.map(ring => [c.county, ring]));
  for (const [n, lat, lng] of AROUND) {
    assert.match(n, /^[A-Z][a-z]+( [A-Z][a-z]+)*, (IN|KY|MI|IL|NY|PA|WV)$/);
    assert.ok(isNearOhio({lat, lng}), n);
    assert.equal(ohio.find(([, ring]) => inside([lng, lat], ring))?.[0], undefined, n);
  }
  assert.deepEqual(
    AROUND.map(t => t[0]),
    AROUND.map(t => t[0]).sort(),
  );
});
test('towns are in Ohio, listed once, and include every county seat', () => {
  assert.equal(new Set(towns.map(t => t[0])).size, towns.length);
  for (const [n, lat, lng] of towns) assert.ok(n && inOhio(lat, lng), n);
  const names = new Set(towns.map(t => t[0]));
  assert.deepEqual(
    counties.map(c => c.seat).filter(s => !names.has(s)),
    [],
  );
});

/* ---------- the presidential sites ---------- */
const presidential = read('presidential.json');
test('the 18 presidential sites each have an ID of their own that starts with the state', () => {
  assert.equal(presidential.length, 18);
  const ids = presidential.map(s => s.id);
  assert.equal(new Set(ids).size, 18);
  for (const id of ids) assert.match(id, /^oh-[a-z]+(-[a-z]+)+$/);
  // saved visits and backups hold them, so none may ever go away
  assert.deepEqual(ids, [
    'oh-harrison-tomb',
    'oh-grant-birthplace',
    'oh-grant-boyhood-home',
    'oh-grant-schoolhouse',
    'oh-hayes-birthplace',
    'oh-hayes-library',
    'oh-garfield-home',
    'oh-garfield-birthplace',
    'oh-garfield-memorial',
    'oh-b-harrison-birthplace',
    'oh-mckinley-museum',
    'oh-mckinley-memorial',
    'oh-mckinley-birthplace',
    'oh-first-ladies',
    'oh-taft-home',
    'oh-harding-birthplace',
    'oh-harding-home',
    'oh-harding-memorial',
  ]);
});
test('each one has a full address, a Google ID of its own, and is in the county it says', () => {
  const ids = new Set(presidential.map(s => s.main.google));
  assert.equal(ids.size, 18);
  const taken = new Set(sites.flatMap(s => [s.main, ...(s.also ?? [])]).map(b => b.google));
  for (const {id, in: code, town, main} of presidential) {
    assert.ok(main.name && main.street && main.city && town, id);
    assert.match(main.zip, /^4[3-5]\d{3}$/, id);
    assert.match(main.google, /^ChIJ[\w-]{23}$/, id);
    assert.ok(!taken.has(main.google), id);
    const [lat, lng] = main.at;
    const {rings} = counties.find(c => c.fips === code);
    assert.ok(
      rings.some(ring => inside([lng, lat], ring)),
      `${id} is outside its county`,
    );
  }
});
test('each says which president, what it is, what to expect and where to look it up', () => {
  for (const {id, about} of presidential) {
    assert.match(about.president, /^[A-Z][\w. ]+$/, id);
    for (const text of [about.text, about.open]) assert.match(text, /^[A-Z].*\.$/, id);
    // on a small phone that is four lines
    assert.ok(about.text.length <= 150, `${id}: ${about.text.length} letters`);
    assert.ok(about.open.length <= 100, id);
    assert.match(about.web, /^https:\/\/[\w.-]+\/\S*$/, id);
    // hours change, and the website has them
    assert.doesNotMatch(about.open, /\d/, id);
  }
});
test('a place where only a marker is left says so first, and can be seen at any time', () => {
  const marker = presidential.filter(s => s.about.text.startsWith('Only a marker is left.'));
  assert.deepEqual(
    marker.map(s => s.id),
    ['oh-hayes-birthplace', 'oh-b-harrison-birthplace', 'oh-harding-birthplace'],
  );
  for (const {id, about} of marker) assert.match(about.open, /^Outdoors, any time\./, id);
});
test('three of them are close to a courthouse, so check in has to take the closest', () => {
  const at = new Map(presidential.map(s => [s.id, s.main.at]));
  const far = (id, county) =>
    milesBetween(...at.get(id), ...site.get(counties.find(c => c.county === county).fips).main.at);
  assert.ok(far('oh-grant-boyhood-home', 'Brown') < 0.25);
  assert.ok(far('oh-first-ladies', 'Stark') < 0.25);
  assert.ok(far('oh-hayes-birthplace', 'Delaware') < 0.25);
});
test('the scripts that write these files, and read them, know which folder they are in', () => {
  const data = new URL('../../data/', import.meta.url);
  const scripts = fs.readdirSync(data).filter(f => f.endsWith('.py'));
  assert.ok(scripts.length >= 5);
  for (const f of scripts) {
    const named = fs.readFileSync(new URL(f, data), 'utf8').match(/["']app\b[^"']*/g) ?? [];
    assert.ok(named.length, `${f} names a file of the app`);
    for (const file of named) assert.match(file, /^["']app\/public\/[{}\w]+\.json$/, f);
  }
});
