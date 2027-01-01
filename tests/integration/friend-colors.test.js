// Who has been where, on the map: a color for each friend, stripes where you have both been, and
// gray with a number where several friends have.
import assert from 'node:assert/strict';
import {it, statehouse, tempFile, until} from './phone.js';

const visits = codes => ({visits: codes.map(fips => ({fips, visitedOn: '2026-01-05'}))});
// yours, Sam's, Pat's and Kim's
const MINE = ['39001', '39049', '39041', '39097'];
const THEIRS = {
  Sam: ['39049', '39041', '39045', '39089'],
  Pat: ['39041', '39045', '39129'],
  Kim: ['39041', '39045'],
};
async function open(phone, names = Object.keys(THEIRS), options) {
  const p = await phone(options);
  const app = await p.open();
  await app.give('#old', tempFile('mine.json', visits(MINE)));
  await app.see('#told', '4 visits added.');
  for (const name of names) await app.merge(tempFile('x.json', visits(THEIRS[name])), name);
  await app.tap('#menuoff');
  return {p, app};
}
const colors = async (app, ...codes) => {
  const all = await Promise.all(codes.map(c => app.color(c)));
  return all.map(c => c.replace(/^co ?/, ''));
};
// the numbers of friends on the map, by county
const numbers = app =>
  app.page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('#several g')].map(g => [g.dataset.n, g.textContent]),
    ),
  );
const choices = app => app.$('#whose option').allInnerTexts();
const picked = app =>
  app.page.evaluate(() => document.querySelector('.colors input:checked').value);

it('one friend: stripes where you have both been, and a key that counts each kind', async ({
  phone,
}) => {
  const {app} = await open(phone, ['Sam']);
  assert.deepEqual(await colors(app, '39001', '39049', '39045', '39003'), [
    'lit',
    'both gold',
    'pal gold',
    '',
  ]);
  await app.see('#key', /^Only you 2\s+Both 2\s+Only Sam 2$/);
  assert.deepEqual(await choices(app), ['Everyone', 'Only mine']);
  assert.deepEqual(await numbers(app), {});
  await app.mark('39045');
  assert.deepEqual(await colors(app, '39045'), ['both gold']);
  await app.see('#key', /^Only you 2\s+Both 3\s+Only Sam 1$/);
});
it('several friends: a color each, and gray with a number where more than one has been', async ({
  phone,
}) => {
  const {app} = await open(phone);
  assert.deepEqual(await colors(app, '39001', '39049', '39041', '39045', '39089', '39129'), [
    'lit',
    'both gold',
    'both several',
    'pal several',
    'pal gold',
    'pal orange',
  ]);
  assert.deepEqual(await numbers(app), {39041: '3', 39045: '3'});
  await app.see('#key', /^Kim\s+Pat\s+Sam\s+Several\s+You too$/);
  await app.county('39045');
  await app.see('#pals', t => ['Sam, ', 'Pat, ', 'Kim, '].every(n => t.includes(n)));
  assert.deepEqual(
    await app.page.evaluate(() =>
      [...document.querySelectorAll('#pals article')].map(a => a.className),
    ),
    ['gold', 'orange', 'purple'],
    'the card has the same colors',
  );
});
it('one friend can be picked, and the map, the list and the counts follow, also after closing', async ({
  phone,
}) => {
  const {p, app: first} = await open(phone);
  let app = first;
  await app.see('#g-all', '7 together');
  await app.$('#whose').selectOption({label: 'Pat'});
  await app.see('#g-all', '6 together');
  await app.see('#key', /^Only you 3\s+Both 1\s+Only Pat 2$/);
  assert.deepEqual(await colors(app, '39049', '39041', '39045', '39089'), [
    'lit',
    'both orange',
    'pal orange',
    '',
  ]);
  assert.deepEqual(await numbers(app), {});
  assert.match(await app.line('39045'), /Pat/);
  assert.doesNotMatch(await app.line('39045'), /Sam|other/);
  await app.tap('#g-all');
  await app.count(6);
  await app.county('39045');
  await app.see('#pals', /Sam, /, 'the card still names everyone');
  await app.tap('#x');
  await app.close();
  app = await p.open();
  await app.see('#g-all', '6 together');
  await app.tap('#pallist button[aria-label="Remove Pat"]');
  await app.yes();
  await app.tap('#menuoff');
  await app.see('#key', /^Kim\s+Sam\s/, 'everyone is back when the one who was picked is gone');
  await app.see('#g-all', '6 together');
  assert.deepEqual(await numbers(app), {39041: '2', 39045: '2'});
});
it('the friend who was picked stays when the others are removed', async ({phone}) => {
  const {app} = await open(phone, ['Sam', 'Pat']);
  await app.$('#whose').selectOption({label: 'Pat'});
  await app.see('#key', /^Only you 3\s+Both 1\s+Only Pat 2$/);
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.yes();
  await app.tap('#menuoff');
  await app.see('#key', /^Only you 3\s+Both 1\s+Only Pat 2$/);
  assert.deepEqual(await choices(app), ['Everyone', 'Only mine']);
  assert.equal(await app.$('#whose').inputValue(), '', 'with one friend, that is everyone');
  await app.$('#whose').selectOption({label: 'Only mine'});
  assert.deepEqual(await colors(app, '39129'), ['']);
});
it('only mine: a map without friends, and the counts, the list and a trip go by yours', async ({
  phone,
}) => {
  const {p, app: first} = await open(phone);
  let app = first;
  assert.deepEqual(await choices(app), ['Everyone', 'Only mine', 'Kim', 'Pat', 'Sam']);
  await app.tap('#g-all');
  await app.count(7);
  const alone = async () => {
    await app.count(4);
    await app.see('#note', '84 to go.');
    assert.equal(await app.$('#whose').inputValue(), 'mine');
    assert.deepEqual(await colors(app, '39001', '39049', '39041', '39045', '39089'), [
      'lit',
      'lit',
      'lit',
      '',
      '',
    ]);
    assert.deepEqual(await numbers(app), {});
    assert.equal(await app.$('#g-mine').count(), 0, 'both buttons would say the same');
    assert.equal(await app.$('#key').count(), 0, 'and so would the key');
    assert.doesNotMatch(await app.line('39041'), /also/);
    assert.doesNotMatch(await app.line('39045'), /Sam|Pat|Kim/);
  };
  await app.$('#whose').selectOption({label: 'Only mine'});
  await alone();
  await app.tap('#t-done');
  assert.equal((await app.rows()).length, 4);
  await app.tap('#t-all');
  await app.county('39045');
  await app.see('#pals', /Sam, /, 'the card still says who has been');
  await app.tap('#x');
  await app.trip('Central Ohio');
  await app.see('#trip', /3 of 14 visited/);
  await app.tap('#tripoff');
  await until(async () => (await app.stored('settings')).find(s => s.id === 'trip').value, null);
  await app.close();
  app = await p.open();
  await alone();
  await app.$('#whose').selectOption({label: 'Everyone'});
  await app.count(7);
  assert.equal(await app.$('#g-all').getAttribute('aria-pressed'), 'true', 'as it was before');
  await app.see('#key', /You too$/);
});
it('a new friend is on the map at once, also when only yours were shown', async ({phone}) => {
  const {app} = await open(phone, ['Sam']);
  await app.$('#whose').selectOption({label: 'Only mine'});
  assert.deepEqual(await colors(app, '39129'), ['']);
  await app.merge(tempFile('pat.json', visits(THEIRS.Pat)), 'Pat');
  await app.tap('#menuoff');
  assert.deepEqual(await colors(app, '39129', '39089'), ['pal orange', 'pal gold']);
  assert.equal(await app.$('#whose').inputValue(), '');
});
it('a new friend gets a color nobody has, or the one that is picked, and Edit changes it', async ({
  phone,
}) => {
  const {p, app: first} = await open(phone, ['Sam']);
  let app = first;
  await app.give('#pal', tempFile('pat.json', visits(THEIRS.Pat)));
  await app.see('#palask', 'Whose file is this?');
  assert.equal(await picked(app), 'orange');
  await app.see('.colors legend', 'Color on the map: Orange');
  await app.$('.colors input[value=green]').tap();
  await app.see('.colors legend', 'Color on the map: Green');
  await app.$('#palname').fill('Pat');
  await app.tap('#palok');
  await app.see('#met', /^Merged Pat's file/);
  await app.tap('#menuoff');
  assert.deepEqual(await colors(app, '39129'), ['pal green']);
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  assert.equal(await picked(app), 'gold');
  assert.equal(await app.$('#palname').inputValue(), 'Sam');
  await app.$('.colors input[value=pink]').tap();
  await app.tap('#palno');
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  assert.equal(await picked(app), 'gold', 'Cancel leaves it as it was');
  await app.$('.colors input[value=pink]').tap();
  await app.tap('#palok');
  await until(() => app.$('#palform').count(), 0);
  await app.tap('#menuoff');
  assert.deepEqual(await colors(app, '39089'), ['pal pink']);
  await app.merge(tempFile('sam.json', visits(['39089'])), 'Sam');
  await app.close();
  app = await p.open();
  await app.tap('#menuon');
  assert.deepEqual(
    await app.page.evaluate(() =>
      [...document.querySelectorAll('#pallist b')].map(b => [
        b.textContent,
        b.querySelector('i').className,
      ]),
    ),
    [
      ['Pat', 'green'],
      ['Sam', 'pink'],
    ],
    'also after a newer file and closing the app',
  );
});
it('the colors can be picked with a keyboard, and are read out', async ({phone}) => {
  const {app} = await open(phone, ['Sam']);
  await app.tap('#pallist button[aria-label="Edit Sam"]');
  await app.page.getByRole('group', {name: 'Color on the map: Gold'}).waitFor();
  await app.page.getByRole('radio', {name: 'Gold'}).focus();
  await app.page.keyboard.press('ArrowRight');
  await app.page.getByRole('radio', {name: 'Orange', checked: true}).waitFor();
  await app.page.keyboard.press('Enter');
  await until(() => app.$('#palform').count(), 0);
  await app.tap('#menuoff');
  assert.deepEqual(await colors(app, '39089'), ['pal orange']);
});
it('a trip hides the numbers of friends, and closing it brings them back', async ({phone}) => {
  const {app} = await open(phone);
  assert.equal(Object.keys(await numbers(app)).length, 2);
  await app.trip('Central Ohio');
  assert.deepEqual(await numbers(app), {}, 'a number on the map is a stop');
  assert.match((await colors(app, '39041'))[0], /^both several/, 'the colors stay');
  await app.tap('#tripoff');
  assert.equal(Object.keys(await numbers(app)).length, 2);
});
it('near me puts the number in place of the dot, and never over a name', async ({phone}) => {
  const {app} = await open(phone, undefined, {
    permissions: ['geolocation'],
    geolocation: statehouse,
  });
  const apart = () =>
    app.page.evaluate(() => {
      const names = [...document.querySelectorAll('#names text')].map(t =>
        t.getBoundingClientRect(),
      );
      return [...document.querySelectorAll('#several circle')].every(c => {
        const a = c.getBoundingClientRect();
        return names.every(
          b => a.right < b.left || a.left > b.right || a.bottom < b.top + 2 || a.top > b.bottom - 2,
        );
      });
    });
  await app.tap('#zin');
  await app.tap('#zin');
  await until(() => app.$('#names').isVisible(), true);
  assert.ok(await apart(), 'all of Ohio');
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  assert.equal(
    await app.page.evaluate(
      () => [...document.querySelectorAll('.dot')].filter(d => d.style.display !== 'none').length,
    ),
    15,
    '17 in reach, and two of them have a number',
  );
  await app.tap('#zin');
  await until(() => app.$('#names').isVisible(), true);
  assert.ok(await apart(), 'near me');
});
it('stripes are as wide on the screen however far the map is zoomed in', async ({phone}) => {
  const {app} = await open(phone, ['Sam']);
  const wide = () =>
    app.page.evaluate(() => {
      const p = document.querySelector('#both-gold');
      const {a, b} = p.patternTransform.baseVal.consolidate().matrix;
      const zoom = document.querySelector('#map g').getScreenCTM().a;
      return +(p.width.baseVal.value * Math.hypot(a, b) * zoom).toFixed(1);
    });
  const first = await wide();
  assert.ok(first >= 6 && first <= 12, `${first} pixels from one stripe to the next`);
  for (let i = 0; i < 3; i++) {
    await app.tap('#zin');
    assert.equal(await wide(), first);
  }
  await app.page.setViewportSize({width: 700, height: 390});
  await until(wide, first, 'after turning the phone');
});
it('the stripes are really drawn, and stay sharp when the map is zoomed in', async ({phone}) => {
  const {app} = await open(phone, ['Sam']);
  // what is on the screen along a line through Franklin County, below where its name goes
  async function line() {
    const {x, y, width, height} = await app.$('path[data-f="39049"]').boundingBox();
    const long = Math.min(60, width * 0.6);
    const [row] = await app.drawn({
      x: x + (width - long) / 2,
      y: y + height * 0.75,
      width: long,
      height: 1,
    });
    // white has as much blue as the rest, and gold has little
    const seen = row.map(([, , blue]) => blue);
    const share = yes => seen.filter(yes).length / seen.length;
    const white = seen.map(blue => blue > 165);
    return {
      gold: share(blue => blue < 95),
      white: share(blue => blue > 235),
      // how many pixels from one stripe to the next
      apart: (2 * long) / white.filter((w, i) => i && w !== white[i - 1]).length,
    };
  }
  for (const zoom of ['all of Ohio', 'zoomed in']) {
    const {gold, white, apart} = await line();
    const said = `${zoom}: ${JSON.stringify({gold, white, apart})}`;
    assert.ok(gold > 0.25 && white > 0.25, said);
    assert.ok(gold + white > 0.7, `little is blurred. ${said}`);
    assert.ok(apart > 7 && apart < 17, said);
    // toward the open county, which keeps it in the middle
    await app.county('39049');
    await app.page.evaluate(() => {
      document.querySelector('#zin').click();
      document.querySelector('#zin').click();
    });
    await app.tap('#x');
    await app.page.evaluate(() => scrollTo(0, 0)); // it was opened from the list, further down
  }
});
