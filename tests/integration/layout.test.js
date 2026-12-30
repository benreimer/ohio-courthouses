// Nothing covers a button, is cut off, or runs under the parts of the screen a phone keeps for
// itself: the status bar, the camera cutout and the line at the bottom.
// GitHub's computers have a wider font than most, so a screen can pass here and be cut off there.
import assert from 'node:assert/strict';
import {engine, it, tempFile, until} from './phone.js';

const UPRIGHT = {top: 59, right: 0, bottom: 34, left: 0};
const SIDEWAYS = {top: 0, right: 59, bottom: 21, left: 59};
const TABLET = {top: 24, right: 0, bottom: 20, left: 0};
const NONE = {top: 0, right: 0, bottom: 0, left: 0};
const LONG = 'Maximiliana Featherstone-Worthington III'; // as long as a name can be
const visits = ['39035', '39041', '39047', '39049', '39097'].map((fips, i) => ({
  fips,
  visitedOn: '2026-09-28',
  notes: i % 2 ? '' : 'The guard let us see the old courtroom upstairs.',
  updatedAt: '2026-09-28T10:00:00.000Z',
}));

// What is wrong with the screen as it is now, in words. safe: the edges the phone keeps
function problems(safe) {
  const wrong = [];
  const box = e => e.getBoundingClientRect();
  const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  const card = root === document.body ? document.querySelector('#card') : null;
  const towns = document.querySelector('#hits:not([hidden])');
  const all = s => [...root.querySelectorAll(s)].filter(e => box(e).width && box(e).height);
  const name = e =>
    `${e.id ? '#' + e.id : e.tagName.toLowerCase()} “${(e.innerText ?? '').slice(0, 30)}”`.replace(
      /\s+/g,
      ' ',
    );
  const wordsEnd = e => {
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let end = 0;
    while (walk.nextNode()) {
      if (walk.currentNode.parentElement.closest('option')) continue;
      range.selectNodeContents(walk.currentNode);
      end = Math.max(end, range.getBoundingClientRect().right);
    }
    return end;
  };
  // where on the screen it can be seen: inside whatever scrolls it, and below a bar that stays
  const window = e => {
    const seen = {top: safe.top, right: innerWidth, bottom: innerHeight, left: 0};
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible') continue;
      const bar = [...p.querySelectorAll('header')].find(
        h => getComputedStyle(h).position === 'sticky' && !h.contains(e),
      );
      seen.top = Math.max(seen.top, box(p).top, bar ? box(bar).bottom : 0);
      seen.bottom = Math.min(seen.bottom, box(p).bottom);
      seen.left = Math.max(seen.left, box(p).left);
      seen.right = Math.min(seen.right, box(p).right);
    }
    return seen;
  };
  const controls = all('button,a[href],input:not([type=file]),select,textarea,summary,label.pick');
  for (const e of controls) {
    // the list goes on behind the card, and the towns to choose from come up over what is below
    if ((card && !card.contains(e)) || (towns && !towns.contains(e))) continue;
    if (e.disabled && e.closest('.zoom')) continue;
    const {left, top, width, height} = box(e);
    const seen = window(e);
    // far enough in that a round corner is still the button
    const inset = 4 + 0.3 * Math.min(parseFloat(getComputedStyle(e).borderRadius) || 0, height / 2);
    for (const x of [left + inset, left + width / 2, left + width - inset])
      for (const y of [top + inset, top + height / 2, top + height - inset]) {
        if (x <= seen.left || x >= seen.right || y <= seen.top || y >= seen.bottom) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit && !e.contains(hit) && !hit.contains(e) && !hit.closest('label')?.contains(e))
          wrong.push(
            `${name(e)} is covered by ${name(hit.closest('button,a,select,header') ?? hit)}`,
          );
      }
  }
  if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page is too wide');
  for (const e of [...controls, ...all('h1,h2,h3,p,b,i,small,em,label')]) {
    if (e.closest('#pics,.shots,svg')) continue; // photos scroll sideways
    // a colored bar may reach the edge of the screen, but its words may not
    const {paddingLeft, paddingRight} = getComputedStyle(e);
    const bar = !controls.includes(e);
    const left = box(e).left + (bar ? parseFloat(paddingLeft) : 0);
    const right = box(e).right - (bar ? parseFloat(paddingRight) : 0);
    if (left < safe.left - 0.5 || right > innerWidth - safe.right + 0.5)
      wrong.push(`${name(e)} runs under the side of the screen`);
    // only its words: a button that picks a file has a wide, unseen input in it
    if (getComputedStyle(e).display !== 'inline' && !e.matches('input,select,textarea'))
      if (wordsEnd(e) > box(e).right + 1) wrong.push(`${name(e)} is cut off`);
  }
  return [...new Set(wrong)].slice(0, 8); // enough to see what happened
}
async function open(phone, width, height, safe = NONE, init) {
  const p = await phone({viewport: {width, height}}, init);
  const app = await p.open();
  if (safe !== NONE) {
    const c = await p.newCDPSession(app.page);
    await c.send('Emulation.setSafeAreaInsetsOverride', {insets: safe});
  }
  app.fine = async what =>
    assert.deepEqual(await app.page.evaluate(problems, safe), [], `${width} by ${height}: ${what}`);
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
    await app.fine('what changed');
    await app.page.evaluate(() => document.querySelector('#plan').scrollIntoView());
    const plan = await app.box('#plan');
    await app.page.touchscreen.tap(plan.x + plan.width - 12, plan.y + plan.height / 2);
    await app.see('#trip h2', 'Plan a trip', 'the end of the button is still the button');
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
        for (const b of ['#count', '#zin', '#zout']) {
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
it('Start at shows the whole name of a stop, or has a line to itself', async ({phone}) => {
  for (const [width, height] of [...PHONES, [360, 640], [430, 760], [932, 430], [1180, 820]]) {
    const app = await open(phone, width, height);
    await app.trip('All of Ohio');
    const {cut, whole} = await app.page.evaluate(() => {
      const list = document.querySelector('#startat');
      const {font, paddingLeft, paddingRight} = getComputedStyle(list);
      const pen = document.createElement('canvas').getContext('2d');
      pen.font = font;
      const arrow = 20;
      const room = list.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - arrow;
      return {
        cut: [...list.options].map(o => o.text).filter(t => pen.measureText(t).width > room),
        whole: list.offsetWidth === document.querySelector('#trip').clientWidth,
      };
    });
    assert.ok(whole || !cut.length, `${width} by ${height} cuts off ${cut.length}: ${cut[0]}`);
    assert.ok(!cut.includes('Franklin, Columbus'), `${width} by ${height}`);
    await app.close();
  }
});
it('a long trip name keeps its distance, as a short one does', async ({phone}) => {
  for (const [width, height] of PHONES) {
    const app = await open(phone, width, height);
    await app.trip('Central Ohio');
    const space = async () => {
      const [name, next] = [await app.box('#trip h2'), await app.box('#tripsum')];
      const panel = await app.box('#trip');
      return {above: name.y - panel.y, below: next.y - name.y - name.height};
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
    const [others, rename] = [await app.box('#others'), await app.box('#retitle')];
    assert.ok(others.y + others.height <= rename.y + 0.5, 'the buttons below it do not overlap');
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
    await app.tap('#hits li >> nth=0');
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
