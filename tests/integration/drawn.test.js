// The colors of the map and its key, read from a picture of the screen. The other tests go by the
// names of the styles, so they would not notice a color that is never drawn.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {it, statehouse, tempFile, until} from './phone.js';

// what each color should be, in light and in dark
const page = fs.readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const both = start => {
  const [, light, dark] = page.match(
    new RegExp(`${start}[^;}]*?light-dark\\((#\\w{6}),(#\\w{6})\\)`),
  );
  return {light: hex(light), dark: hex(dark)};
};
const INK = {
  you: both('--lit:'),
  nobody: both('--land:'),
  ...Object.fromEntries(
    ['gold', 'orange', 'purple', 'green', 'pink', 'several'].map(c => [
      c,
      both(`\\.${c}\\{--pal:`),
    ]),
  ),
};
const NUMBER = hex('#1b3f95'); // the circle under a number
const like = (a, b, by = 14) => a.every((n, i) => Math.abs(n - b[i]) <= by);
const which = (scheme, seen) =>
  Object.keys(INK).find(name => like(seen, INK[name][scheme])) ?? `rgb(${seen})`;

const visits = codes => ({visits: codes.map(fips => ({fips, visitedOn: '2026-01-05'}))});
const MINE = ['39001', '39049', '39041', '39097'];
const THEIRS = {
  Sam: ['39049', '39041', '39045', '39089', '39007'],
  Pat: ['39041', '39045', '39129', '39007'],
  Kim: ['39049', '39041', '39045', '39027'],
};
async function open(phone, names, options) {
  const app = await (await phone(options)).open();
  await app.give('#old', tempFile('mine.json', visits(MINE)));
  await app.see('#told', '4 visits added.');
  for (const name of names) await app.merge(tempFile('x.json', visits(THEIRS[name])), name);
  await app.tap('#menuoff');
  await app.page.evaluate(() => scrollTo(0, 0));
  // a county fades to its new color
  await until(
    () => app.page.evaluate(() => document.getAnimations().length),
    0,
    'the colors have settled',
  );
  return app;
}
// a square inside a county, on its left side. down: how far, to stay clear of a name or a number,
// which are in the middle
async function patch(app, code, size, down = 0.5) {
  const spot = await app.page.evaluate(
    ([code, size, down]) => {
      const county = document.querySelector(`path[data-f="${code}"]`);
      const {x, y, width, height} = county.getBoundingClientRect();
      const at = {x: Math.round(x + width * 0.14), y: Math.round(y + (height - size) * down)};
      const inside = [0, size].every(dx =>
        [0, size].every(dy => document.elementFromPoint(at.x + dx, at.y + dy) === county),
      );
      return inside && at;
    },
    [code, size, down],
  );
  assert.ok(spot, `there is room in ${code}`);
  return app.drawn({...spot, width: size, height: size});
}
const inKey = async (app, n) => {
  const {x, y, width, height} = await app.$(`#key li:nth-child(${n}) i`).boundingBox();
  return app.drawn({x: x + 2, y: y + 2, width: width - 4, height: height - 4});
};
const plain = (scheme, rows) => {
  const all = [...new Set(rows.flat().map(p => which(scheme, p)))];
  return all.length === 1 ? all[0] : all;
};
// striped from corner to corner: every row and every column goes through both colors
function slanted(scheme, rows, color) {
  const seen = rows.flat().map(p => which(scheme, p));
  const share = name => seen.filter(c => c === name).length / seen.length;
  const said = `${color} ${share(color).toFixed(2)}, white ${share('you').toFixed(2)}`;
  assert.ok(share(color) > 0.2 && share('you') > 0.2, said);
  // the edges of a stripe are a mix, and count as the color they are closest to
  const away = (p, name) => Math.hypot(...p.map((n, i) => n - INK[name][scheme][i]));
  const colored = rows.map(row => row.map(p => away(p, color) < away(p, 'you')));
  const columns = colored[0].map((_, i) => colored.map(row => row[i]));
  for (const line of [...colored, ...columns])
    assert.equal(new Set(line).size, 2, `they are straight. ${said}`);
}

for (const colorScheme of ['light', 'dark']) {
  it(`the map and the key are drawn in the same colors, ${colorScheme}`, async ({phone}) => {
    const app = await open(phone, ['Sam', 'Pat', 'Kim'], {colorScheme});
    const map = {};
    for (const [who, code] of Object.entries({
      you: '39001',
      nobody: '39003',
      Sam: '39089',
      Pat: '39129',
      Kim: '39027',
      Several: '39045',
    }))
      map[who] = plain(colorScheme, await patch(app, code, 5));
    assert.deepEqual(map, {
      you: 'you',
      nobody: 'nobody',
      Sam: 'gold',
      Pat: 'orange',
      Kim: 'purple',
      Several: 'several',
    });
    await app.see('#key', /^Kim\s+Pat\s+Sam\s+Several\s+You too$/);
    const key = [];
    for (const n of [1, 2, 3, 4]) key.push(plain(colorScheme, await inKey(app, n)));
    assert.deepEqual(key, [map.Kim, map.Pat, map.Sam, map.Several]);
    slanted(colorScheme, await inKey(app, 5), 'several');
    // closer, because the number takes up most of the county
    await app.tap('#zin');
    await app.tap('#zin');
    slanted(colorScheme, await patch(app, '39049', 24, 0.85), 'several');
  });
  it(`with one friend, the stripes slant on the map and in the key, ${colorScheme}`, async ({
    phone,
  }) => {
    const app = await open(phone, ['Sam'], {colorScheme});
    await app.see('#key', /^Only you 2\s+Both 2\s+Only Sam 3$/);
    assert.equal(plain(colorScheme, await inKey(app, 1)), 'you');
    slanted(colorScheme, await inKey(app, 2), 'gold');
    assert.equal(plain(colorScheme, await inKey(app, 3)), 'gold');
    slanted(colorScheme, await patch(app, '39049', 14), 'gold');
  });
}

it('the number of friends is drawn in white on a dark circle', async ({phone}) => {
  const app = await open(phone, ['Sam', 'Pat']);
  const clip = await app.$('#several [data-n="39045"] circle').boundingBox();
  const seen = (await app.drawn(clip)).flat();
  const share = color => seen.filter(p => like(p, color, 30)).length / seen.length;
  const [circle, number] = [share(NUMBER), share([255, 255, 255])];
  assert.ok(circle > 0.4, `the circle is ${circle.toFixed(2)} of it`);
  assert.ok(number > 0.03, `the number is ${number.toFixed(2)} of it`);
});
it('near me fades the counties and the numbers that are out of reach, and no others', async ({
  phone,
}) => {
  const app = await open(phone, ['Sam', 'Pat'], {
    permissions: ['geolocation'],
    geolocation: statehouse,
  });
  const strength = () =>
    app.page.evaluate(() =>
      ['39045', '39007'].map(code =>
        ['path[data-f="X"]', '#several [data-n="X"]'].map(
          s => +getComputedStyle(document.querySelector(s.replace('X', code))).opacity,
        ),
      ),
    );
  assert.deepEqual(await strength(), [
    [1, 1],
    [1, 1],
  ]);
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  const [near, far] = await strength();
  assert.deepEqual(near, [1, 1], 'Fairfield County is in reach');
  for (const n of far) assert.ok(n > 0.2 && n < 0.7, `Ashtabula County is not: ${far}`);
});
it('on a trip, a name makes no room for a number of friends that is not there', async ({phone}) => {
  const app = await open(phone, ['Sam', 'Pat']);
  const name = () =>
    app.page.evaluate(() => {
      const names = [...document.querySelectorAll('#names text')];
      return +names.find(t => t.textContent === 'Ashtabula').getAttribute('y');
    });
  await app.trip('Central Ohio');
  const withFriends = await name();
  await app.tap('#tripoff');
  await app.$('#whose').selectOption({label: 'Only mine'});
  await app.trip('Central Ohio');
  assert.equal(await app.color('39007'), 'co far');
  assert.equal(withFriends, await name());
  await app.tap('#tripoff');
  const alone = await name();
  await app.$('#whose').selectOption({label: 'Everyone'});
  assert.ok((await name()) < alone, 'without a trip it is above the number');
});
it('the ends of a custom trip are marked with a dark letter on yellow, beside the place', async ({
  phone,
}) => {
  const app = await open(phone, []);
  await app.tap('#plan');
  await app.tap('#custom');
  await app.$('#fromtown').fill('columbus');
  await app.tap('#fromtownhits li >> nth=0');
  await app.tap('#tospot');
  await until(() => app.page.evaluate(() => scrollY), 0);
  const seen = (await app.drawn(await app.$('#ends rect').boundingBox())).flat();
  const share = color => seen.filter(p => like(p, color, 30)).length / seen.length;
  const [yellow, letter] = [share(hex('#ffd76a')), share(NUMBER)];
  assert.ok(yellow > 0.4, `yellow is ${yellow.toFixed(2)} of it`);
  assert.ok(letter > 0.1, `the letter and the edge are ${letter.toFixed(2)} of it`);
  const across = async s => {
    const {x, width} = await app.$(s).boundingBox();
    return [x, x + width];
  };
  assert.ok((await across('#ends rect'))[0] >= (await across('#ends circle'))[1], 'side by side');
});
