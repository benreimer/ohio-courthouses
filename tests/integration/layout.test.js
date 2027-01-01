// Layout problems that were found once, and what looks.js can't see by itself.
// looks.js finds anything covered, cut off or past the side of the screen, in every whole-app test.
// GitHub's computers have a wider font than most, so a screen can pass here and be cut off there.
import assert from 'node:assert/strict';
import {engine, it, tempFile, until} from './phone.js';
import {keepClear, look, lookAround, NONE, SIDEWAYS} from './looks.js';

const UPRIGHT = {top: 59, right: 0, bottom: 34, left: 0};
const TABLET = {top: 24, right: 0, bottom: 20, left: 0};
// as long as a name can be, with spaces and without
const LONG = 'Maximiliana Featherstone-Worthington III';
const ONE_WORD = 'Wolfeschlegelsteinhausenbergerdorffmayer';
const visits = ['39035', '39041', '39047', '39049', '39097'].map((fips, i) => ({
  fips,
  visitedOn: '2026-09-28',
  notes: i % 2 ? '' : 'The guard let us see the old courtroom upstairs.',
  updatedAt: '2026-09-28T10:00:00.000Z',
}));

async function open(phone, width, height, safe = NONE, init) {
  const p = await phone({viewport: {width, height}}, init);
  const app = await p.open();
  if (safe !== NONE) await keepClear(app.page, safe);
  app.fine = async what =>
    assert.deepEqual(await look(app.page, safe), [], `${width} by ${height}: ${what}`);
  app.box = s => app.$(s).first().boundingBox();
  app.scroll = (s, by) =>
    app.page.evaluate(
      ([s, by]) => {
        const e = document.querySelector(s);
        const was = e.scrollTop;
        e.scrollTop += by;
        return e.scrollTop > was;
      },
      [s, by],
    );
  return app;
}
async function fill(app) {
  await app.give('#old', tempFile('visits.json', {visits}));
  await app.see('#told', '5 visits added.');
  await app.merge(tempFile('long.json', {visits: visits.slice(1, 4)}), LONG);
  await app.merge(tempFile('sam.json', {visits: visits.slice(1, 2)}), 'Sam');
  await app.tap('#menuoff');
}
const inSafari = engine !== 'chromium' && 'only Chrome can pretend to have a camera cutout';
const PHONES = [
  [320, 568],
  [375, 667],
  [390, 760],
  [844, 390],
];

/* ---------- one test for each problem that was found ---------- */
it("the menu's × never covers a button, wherever the menu is scrolled", async ({phone}) => {
  for (const [width, height] of PHONES) {
    const app = await open(phone, width, height);
    await fill(app);
    await app.tap('#menuon');
    for (let at = 0; at === 0 || (await app.scroll('#menubox', 24)); at++)
      await app.fine(`the menu, scrolled ${at * 24}`);
    await app.tap('#news');
    await until(() => app.$('#changes').isVisible(), true);
    for (let at = 0; at === 0 || (await app.scroll('#whatsnew', 60)); at++)
      await app.fine(`what changed, scrolled ${at * 60}`);
    await app.tap('#newsoff');
    await app.page.evaluate(() => document.querySelector('#plan').scrollIntoView());
    const plan = await app.box('#plan');
    await app.page.touchscreen.tap(plan.x + plan.width - 12, plan.y + plan.height / 2);
    await app.see('#trip h2', 'Trips', 'the end of the button is still the button');
    await app.close();
  }
});
it('a card can be closed from wherever it is scrolled, and still says which one it is', async ({
  phone,
}) => {
  for (const [width, height] of PHONES) {
    const app = await open(phone, width, height);
    await fill(app);
    await app.county('39035');
    await app.scroll('#card', 1e6);
    const [card, x, who] = [await app.box('#card'), await app.box('#x'), await app.box('#who')];
    for (const [what, b] of Object.entries({x, who}))
      assert.ok(
        b.y >= card.y && b.y + b.height <= card.y + 100,
        `${width} by ${height}: ${what} is at ${b.y}, and the card starts at ${card.y}`,
      );
    await app.fine('a card, scrolled to its end');
    await app.page.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2);
    await until(() => app.$('#card').count(), 0);
    await app.close();
  }
});
it(
  'nothing is under the camera cutout, the status bar or the line at the bottom',
  {skip: inSafari},
  async ({phone}) => {
    for (const [width, height, safe] of [
      [390, 844, UPRIGHT],
      [844, 390, SIDEWAYS],
      [932, 430, SIDEWAYS],
    ]) {
      const app = await open(phone, width, height, safe);
      await fill(app);
      await app.fine('the whole screen');
      await app.tap('#nearon');
      await app.fine('near me');
      await app.tap('#nearoff');
      await app.trip('Central Ohio');
      await app.fine('a trip');
      await app.county('39049');
      await app.addPhotos('pic1.jpg');
      await app.fine('a card');
      if (width > 860)
        for (const b of ['#zin', '#zout']) {
          const {x, width: wide} = await app.box(b);
          assert.ok(x + wide <= (await app.box('#card')).x, `the card beside the map covers ${b}`);
        }
      await app.scroll('#card', 1e6);
      const last = await app.box('#go2');
      assert.ok(last.y + last.height <= height - safe.bottom, 'the end of the card is in reach');
      await app.$('#pics button').first().tap();
      await app.fine('a photo');
      for (const b of ['#bin', '#shut']) {
        const {y, height: tall} = await app.box(b);
        assert.ok(y + tall <= height - safe.bottom, b);
      }
      await app.tap('#shut');
      await app.page.evaluate(() => document.querySelector('#x').click());
      await app.tap('#menuon');
      await app.fine('the menu');
      assert.ok((await app.box('#menuoff')).y >= safe.top);
      await app.close();
      const web = await open(phone, width, height, safe, null);
      await web.fine('the reminder to add it to the home screen');
      await web.close();
    }
  },
);
it(
  'on a tablet turned sideways there is space below the status bar',
  {skip: inSafari},
  async ({phone}) => {
    const app = await open(phone, 1180, 820, TABLET);
    for (const s of ['h1', '#nearon', '#menuon'])
      assert.ok((await app.box(s)).y >= TABLET.top + 10, `${s} is at ${(await app.box(s)).y}`);
    await app.fine('the whole screen');
  },
);
it('Start at shows every stop in full', async ({phone}) => {
  for (const [width, height] of [...PHONES, [360, 640], [430, 760], [932, 430], [1180, 820]]) {
    const app = await open(phone, width, height);
    await app.trip('All of Ohio');
    await app.fine('all 88 stops');
    await app.close();
  }
});
it('a long trip name keeps its distance, as a short one does', async ({phone}) => {
  for (const [width, height] of PHONES) {
    const app = await open(phone, width, height);
    await app.trip('Central Ohio');
    const space = async () => {
      await app.page.evaluate(() => scrollTo(0, 0));
      const [name, bar] = [await app.box('#trip h2'), await app.box('#trip .bar')];
      const map = await app.box('#map');
      assert.ok(bar.height < height * 0.2, `the bar is ${bar.height} of ${height}`);
      return {above: name.y - bar.y, below: map.y - name.y - name.height};
    };
    const short = await space();
    await app.tap('#keep');
    await app.$('#ownname').fill(LONG);
    await app.tap('#ownok');
    await app.see('#trip h2', LONG);
    const long = await space();
    assert.ok(short.below >= 8, `a short one: ${short.below}`);
    assert.ok(long.below >= 8, `${width} by ${height}: ${long.below} below it`);
    assert.ok(long.above >= -0.5, `${width} by ${height}: it starts ${long.above} from the top`);
    await app.close();
  }
});
it('a link starts where its line does or right after the words before it, and the date fits', async ({
  phone,
}) => {
  const app = await open(phone, 320, 568);
  await fill(app);
  // the space between a link and the words before it on its line, or the start of the line
  const space = (link, text) =>
    app.page.evaluate(
      ([link, text]) => {
        const [a, p] = [link, text].map(s => document.querySelector(s));
        const {left, top, height} = a.getBoundingClientRect();
        const middle = top + height / 2;
        const before = document.createRange();
        before.setStart(p, 0);
        before.setEndBefore(a);
        const ends = [...before.getClientRects()]
          .filter(r => r.width > 1 && r.top < middle && r.bottom > middle)
          .map(r => r.right);
        const from = ends.length ? Math.max(...ends) : p.getBoundingClientRect().left;
        const gap = left + parseFloat(getComputedStyle(a).paddingLeft) - from;
        return {first: !ends.length, gap: Math.round(gap)};
      },
      [link, text],
    );
  const neat = async (link, text) => {
    const {first, gap} = await space(link, text);
    assert.ok(gap >= 0 && gap <= (first ? 0 : 6), `${link}: ${gap}, first on its line: ${first}`);
  };
  await neat('#backup', '#note');
  await app.give(
    '#old',
    tempFile('other.json', JSON.stringify({owner: 'u-0123456789abcdef', visits})),
  );
  await app.see('#told', /Whose is it\?/);
  await neat('#ismine', '#told');
  await neat('#istheirs', '#told');
  await app.tap('#menuoff');
  await app.county('39049');
  const room = await app.page.evaluate(() => {
    const date = document.querySelector('#date');
    const {font, paddingLeft, paddingRight} = getComputedStyle(date);
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = font;
    const icon = 24; // the calendar, which only Android has
    const inside = date.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    return inside - icon - pen.measureText('09/28/2026').width;
  });
  assert.ok(room >= 0, `the date is ${-room} short of room`);
});

it('what the app or a keyboard goes to is below the bar with the ×, not behind it', async ({
  phone,
}) => {
  const app = await open(phone, 390, 760);
  await fill(app);
  await app.give(
    '#old',
    tempFile('other.json', JSON.stringify({owner: 'u-0123456789abcdef', visits})),
  );
  await app.tap('#istheirs');
  const under = async (s, bar) => {
    const b = await app.box(bar);
    return (await app.box(s)).y >= b.y + b.height - 0.5;
  };
  await until(() => under('#friends h2', '#menubox .bar'), true, 'Friends');
  await app.tap('#menuoff');
  await app.county('39049');
  await app.scroll('#card', 1e6);
  await app.$('#go2').focus();
  for (let i = 0; i < 12; i++) {
    await app.page.keyboard.press('Shift+Tab');
    const at = await app.page.evaluate(() => document.activeElement.id);
    if (!at || at === 'x' || at === 'card') break;
    assert.ok(await under('#' + at, '#card .bar'), at);
  }
});

/* ---------- every other screen ---------- */
it('no screen covers a button, cuts off a word or is too wide, on the smallest phone and a usual one', async ({
  phone,
}) => {
  for (const [width, height] of [
    [320, 568],
    [390, 760],
  ]) {
    const app = await open(phone, width, height);
    await app.fine('nothing visited yet');
    await fill(app);
    await app.fine('friends and a reminder');
    await app.$('#q').fill('washington');
    await app.fine('a search');
    await app.$('#q').fill('');
    await app.tap('#nearon');
    await app.$('#town').fill('oakwood');
    await app.fine('towns to choose from');
    await app.tap('#townhits li >> nth=0');
    await app.see('#found', /of Oakwood/);
    await app.fine('near a town');
    await app.tap('#nearoff');
    await app.tap('#plan');
    await app.fine('the trips');
    await app.$('#trips button').first().tap();
    await app.$('#about summary').tap();
    await app.fine('about a trip');
    await app.tap('#keep');
    await app.fine('naming a trip');
    await app.$('#ownname').fill(LONG);
    await app.tap('#ownok');
    await app.see('#trip h2', LONG);
    await app.tap('#untrip');
    await app.fine('the question before a trip is removed');
    await app.no();
    await app.county('39047');
    await app.fine("friends' visits");
    await app.tap('#drop');
    await app.fine('the question before a visit is removed');
    await app.no();
    await app.page.evaluate(() => document.querySelector('#x').click());
    await app.tap('#menuon');
    await app.$('#pallist button').first().tap();
    await app.fine('renaming a friend');
    await app.close();
  }
});

/* ---------- long names ---------- */
it('a long name of one word never runs off the screen or into a county', async ({phone}) => {
  for (const [width, height] of PHONES) {
    const app = await open(phone, width, height);
    const places = ['39007', '39113', '39115', '39157'].map((fips, i) => ({
      fips,
      visitedOn: '2026-09-28',
      notes: i ? '' : 'It rained all day.',
    }));
    const both = {fips: '39035', visitedOn: '2026-09-28', secondBuilding: {seenOn: '2026-09-28'}};
    await app.merge(tempFile('one.json', {visits: [...places, both]}), ONE_WORD);
    await app.fine('the answer to a merge');
    await app.merge(tempFile('long.json', {visits: places.slice(0, 2)}), LONG);
    await app.fine('friends in the menu');
    await app.$('#pallist button').nth(1).tap();
    await app.fine('the question before a friend is removed');
    await app.no();
    await app.tap('#menuoff');
    await app.fine('the list');
    await app.county('39035');
    await app.see('#card', /Seen by Wolfe/);
    await app.fine('the card of a second building');
    await app.page.evaluate(() => document.querySelector('#x').click());
    await app.county('39007');
    await app.fine('a card');
    await app.page.evaluate(() => document.querySelector('#x').click());
    await app.trip('All of Ohio');
    await app.fine('a trip');
    await app.tap('#keep');
    await app.$('#ownname').fill(ONE_WORD);
    await app.tap('#ownok');
    await app.see('#trip h2', ONE_WORD);
    await app.fine('a saved trip');
    await app.tap('#goback');
    await app.fine('your trips');
    await app.close();
  }
});

it('with many friends, the key, the Show menu and the colors to pick from fit every phone', async ({
  phone,
}) => {
  const all = ['39001', '39003', '39005', '39007', '39009', '39011'];
  const names = [ONE_WORD, LONG, 'Sam', 'Christopher Lee', 'Kit', 'Alexandria'];
  for (const [width, height] of PHONES) {
    const app = await open(phone, width, height);
    for (const [i, name] of names.entries())
      await app.merge(
        tempFile('x.json', {
          visits: all.slice(i).map(fips => ({fips, visitedOn: '2026-09-28'})),
        }),
        name,
      );
    await app.$('#pallist button').first().tap();
    await app.fine('changing a friend');
    await app.tap('#menuoff');
    await app.fine('everyone');
    await app.$('#whose').selectOption('mine');
    await app.fine('only mine');
    await app.$('#whose').selectOption({index: 7});
    await app.see('#key', /Only Wolfe/);
    await app.fine('one friend');
    const map = await app.box('#map');
    if (height > width) assert.ok(map.y < height * 0.62, `the map starts at ${map.y}`);
    await app.close();
  }
});

/* ---------- the check itself ---------- */
it('every test notices what is covered, cut off, past the side, out of reach or quietly off', async ({
  phone,
}) => {
  const app = await open(phone, 390, 760);
  // breaks something on purpose, and gives back what the check says about it
  const broken = async (css, doing) => {
    const style = await app.page.addStyleTag({content: css});
    const found = await doing();
    await style.evaluate(e => e.remove());
    return found.join('\n');
  };
  const now = () => look(app.page);
  assert.deepEqual(await now(), []);
  assert.match(
    await broken('#nearon{position:relative;top:40px;z-index:1}', now),
    /#q “” is covered by #nearon/,
  );
  assert.match(
    await broken('#nearon{pointer-events:none}', now),
    /#nearon “Show courthouses near me” ignores taps/,
  );
  assert.match(await broken('#rows b{width:20px}', now), /b “Adams” is cut off/);
  assert.match(
    await broken('main{width:900px}', now),
    /#nearon “Show courthouses near me” runs past/,
  );
  await app.trip('All of Ohio');
  assert.match(await broken('#startat{flex:0 0 120px}', now), /#startat cuts off \d+, such as/);
  await app.tap('#menuon');
  assert.match(
    await broken('#export button{opacity:1 !important}', now),
    /#zip “Back up” is off, but looks as if it works/,
  );
  assert.match(
    await broken('.bar{position:relative}', () => lookAround(app.page, false)),
    /320 by 568: #menuoff “” is out of reach/,
  );
  if (!inSafari)
    assert.match(
      await broken(':root{--l:0px}', () => lookAround(app.page, true)),
      /844 by 390: h2 “Menu” runs past the side/,
    );
  // and a test that taps or waits remembers it until its end
  const before = app.wrong.length;
  await broken('#menubox h2{width:20px}', async () => {
    await app.tap('#check');
    return [];
  });
  assert.match(app.wrong.splice(before).join('\n'), /after tapping #check: h2 “Backup” is cut off/);
});
