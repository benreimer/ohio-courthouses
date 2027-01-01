// The map and the header above it.
import assert from 'node:assert/strict';
import {engine, it, pause, statehouse, tempFile, until} from './phone.js';
const view = app =>
  app.page.evaluate(() => {
    const [, x, y, k] = document
      .querySelector('#map > g')
      .getAttribute('transform')
      .match(/translate\((\S+) (\S+)\) scale\((\S+)\)/)
      .map(Number);
    return {x, y, k, H: document.querySelector('#map').viewBox.baseVal.height};
  });
const middle = (app, s) =>
  app.$(s).evaluate(e => {
    const b = e.getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  });
const near = (a, b, by, why) =>
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= by, `${why}: ${a} and ${b}`);
const computer = {
  viewport: {width: 1280, height: 800},
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
};
const visits = codes => ({
  visits: codes.map(fips => ({
    fips,
    visitedOn: '2026-01-05',
    updatedAt: '2026-01-05T10:00:00.000Z',
  })),
});

it('zooming in keeps the open county in the middle', async ({phone}) => {
  const app = await (await phone(computer, null)).open();
  await app.$('#rows button[data-f="39007"]').click();
  await app.$('#zin').click();
  await app.$('#zin').click();
  const was = await middle(app, '#pick');
  await app.$('#zin').click();
  const [x, y] = await middle(app, '#pick');
  const b = await app.$('#map').boundingBox();
  assert.ok(x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height, 'still in view');
  near([x, y], was, 60, 'it hardly moves');
  assert.equal(
    await app.$('#pick').getAttribute('d'),
    await app.$('path[data-f="39007"]').getAttribute('d'),
  );
  await app.page.keyboard.press('Escape');
  assert.equal(await app.$('#pick').getAttribute('d'), '', 'the outline goes with the card');
});
it('the wheel zooms with Ctrl, around the pointer, and otherwise leaves the map alone', async ({
  phone,
}) => {
  const app = await (await phone(computer, null)).open();
  const at = await middle(app, 'path[data-f="39049"]');
  await app.page.mouse.move(...at);
  await app.page.mouse.wheel(0, -200);
  await pause(100);
  assert.equal((await view(app)).k, 1);
  await app.page.keyboard.down('Control');
  await app.page.mouse.wheel(0, -200);
  await app.page.keyboard.up('Control');
  await until(
    async () => (await view(app)).k,
    k => k > 2,
  );
  near(
    await middle(app, 'path[data-f="39049"]'),
    at,
    12,
    'the county under the pointer stays there',
  );
});
it('the map cannot be dragged off the screen', async ({phone}) => {
  const app = await (await phone(computer, null)).open();
  const {mouse} = app.page;
  const drag = async (dx, dy) => {
    const [x, y] = await middle(app, '#map');
    await mouse.move(x, y);
    await mouse.down();
    for (let i = 1; i <= 4; i++) await mouse.move(x + (dx * i) / 4, y + (dy * i) / 4);
    await mouse.up();
    await pause(60);
    return view(app);
  };
  for (let i = 0; i < 2; i++) await app.$('#zin').click();
  for (let i = 0; i < 4; i++) await drag(300, 300);
  let v = await view(app);
  assert.deepEqual([v.x, v.y], [0, 0]);
  for (let i = 0; i < 8; i++) await drag(-300, -300);
  v = await view(app);
  near([v.x, v.y], [1000 * (1 - v.k), v.H * (1 - v.k)], 0.01, 'the far corner');
});
it('a mouse drags the map even when something on the page is selected, and selects nothing itself', async ({
  phone,
}) => {
  // or else the browser starts dragging the selection, and the map stops
  const app = await (await phone(computer, null)).open();
  const {mouse} = app.page;
  const selected = () => app.page.evaluate(() => String(getSelection()).length);
  for (let i = 0; i < 2; i++) await app.$('#zin').click();
  const drag = async (dx, dy) => {
    const [x, y] = await middle(app, '#map');
    const was = await middle(app, 'path[data-f="39049"]');
    await mouse.move(x, y);
    await mouse.down();
    for (let i = 1; i <= 6; i++) await mouse.move(x + (dx * i) / 6, y + (dy * i) / 6);
    await mouse.up();
    await pause(60);
    near(
      await middle(app, 'path[data-f="39049"]'),
      [was[0] + dx, was[1] + dy],
      2,
      'the map followed the mouse',
    );
  };
  assert.equal(
    await app
      .$('path[data-f="39049"]')
      .evaluate(e => e.dispatchEvent(new Event('selectstart', {bubbles: true, cancelable: true}))),
    false,
    'Safari asks even where nothing can be selected',
  );
  await drag(-60, -60);
  assert.equal(await selected(), 0, 'the drag selected nothing');
  await drag(60, 60);
  await app.page.evaluate(() => getSelection().selectAllChildren(document.querySelector('main')));
  assert.ok((await selected()) > 500);
  await drag(-90, -60);
  await drag(90, 60);
  assert.equal(await app.$('#card').isVisible(), false);
});
it(
  'one finger moves a zoomed map, and scrolls the page when it is not zoomed',
  {skip: engine !== 'chromium' && 'only Chrome can fake a finger'},
  async ({phone}) => {
    const p = await phone();
    const app = await p.open();
    const c = await p.newCDPSession(app.page);
    const touch = (type, xs) =>
      c.send('Input.dispatchTouchEvent', {type, touchPoints: xs.map(([x, y], id) => ({x, y, id}))});
    const swipe = async (x, y, dx, dy) => {
      await touch('touchStart', [[x, y]]);
      for (let i = 1; i <= 6; i++) {
        await touch('touchMove', [[x + (dx * i) / 6, y + (dy * i) / 6]]);
        await pause(16);
      }
      await touch('touchEnd', []);
      await pause(60);
    };
    assert.equal(await app.$('#map').evaluate(e => getComputedStyle(e).touchAction), 'pan-y');
    const [x, y] = await middle(app, '#map');
    await swipe(x, y, 0, -120);
    await until(
      () => app.page.evaluate(() => scrollY),
      n => n > 40,
      'the page scrolls',
    );
    let last = -1;
    await until(
      async () => {
        const y = await app.page.evaluate(() => scrollY);
        const same = y === last;
        last = y;
        await pause(100);
        return same;
      },
      true,
      'and comes to rest',
    );
    await app.page.evaluate(() => scrollTo(0, 0));
    assert.equal((await view(app)).x, 0);
    await app.tap('#zin');
    await app.tap('#zin');
    const was = await view(app);
    const top = await app.page.evaluate(() => scrollY);
    assert.equal(await app.$('#map').evaluate(e => getComputedStyle(e).touchAction), 'none');
    await swipe(...(await middle(app, '#map')), -60, -40);
    const now = await view(app);
    assert.ok(now.x < was.x && now.y < was.y);
    assert.equal(await app.page.evaluate(() => scrollY), top);
    assert.equal(await app.$('#card').isVisible(), false);
  },
);
it('names show once there is room for them, at the same size on every screen', async ({phone}) => {
  const app = await (await phone()).open();
  const shown = () => app.$('#names').isVisible();
  const size = () =>
    app.page.evaluate(() => {
      const t = document.querySelector('#names');
      return Math.round(
        +t.getAttribute('font-size') * document.querySelector('#map g').getScreenCTM().a,
      );
    });
  assert.equal(await shown(), false);
  await app.tap('#zin');
  await app.tap('#zin');
  await until(shown, true);
  assert.equal(await size(), 13);
  assert.equal(await app.$('#names text').count(), 88);
  await app.page.setViewportSize({width: 700, height: 390});
  await until(size, 13, 'after turning the phone');
  assert.equal(
    await (
      await (await phone({...computer, viewport: {width: 1800, height: 1300}}, null)).open()
    )
      .$('#names')
      .isVisible(),
    true,
    'a big screen has room from the start',
  );
});
it('near me shows a dot for each courthouse in reach, and dims the rest', async ({phone}) => {
  const app = await (await phone({permissions: ['geolocation'], geolocation: statehouse})).open();
  const dots = () =>
    app.page.evaluate(
      () => [...document.querySelectorAll('.dot')].filter(d => d.style.display !== 'none').length,
    );
  await app.mark('39049');
  assert.equal(await dots(), 0);
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  assert.deepEqual(
    [await dots(), await app.$('.co.far').count(), await app.$('.dot.lit').count()],
    [17, 71, 1],
  );
  near(
    await middle(app, '#you'),
    await middle(app, '#reachline'),
    3,
    'you are in the middle of it',
  );
  assert.ok(
    await app.page.evaluate(() => {
      const after = Node.DOCUMENT_POSITION_FOLLOWING;
      const you = document.querySelector('#you');
      return [...document.querySelectorAll('.dot')].every(
        d => d.compareDocumentPosition(you) & after,
      );
    }),
    'and above the dots',
  );
  await app.$('#miles').fill('30');
  await until(dots, 6);
  const [name, dot] = await app.page.evaluate(() => {
    const at = e => {
      const b = e.getBoundingClientRect();
      return {x: b.x + b.width / 2, y: b.y + b.height / 2, bottom: b.bottom};
    };
    return [
      at([...document.querySelectorAll('#names text')].find(t => t.textContent === 'Delaware')),
      at(document.querySelectorAll('.dot')[20]),
    ];
  });
  assert.ok(
    Math.abs(name.x - dot.x) < 2 && name.bottom < dot.y && name.bottom > dot.y - 15,
    `the name sits just above its dot: ${JSON.stringify([name, dot])}`,
  );
  await app.tap('#nearoff');
  assert.deepEqual([await dots(), await app.$('.co.far').count()], [0, 0]);
});
it('the map can be zoomed to place the starting point exactly', async ({phone}) => {
  const app = await (await phone(computer, null)).open();
  await app.$('#nearon').click();
  await app.$('#town').fill('lima');
  await app.$('#town').press('Enter');
  await app.see('#found', /of Lima/);
  await app.$('#spot').click();
  await app.$('#zin').click();
  await app.$('#zin').click();
  await app.page.mouse.click(
    ...(await app.page.evaluate(() => {
      const d = document.querySelectorAll('.dot')[24];
      d.style.display = '';
      const b = d.getBoundingClientRect();
      d.style.display = 'none';
      return [b.x + b.width / 2, b.y + b.height / 2];
    })),
  );
  await app.see('#found', /your spot near Columbus/);
  await until(async () => (await app.rows())[0], 'Franklin Under 1 mi');
  assert.equal(await app.$('#card').isVisible(), false);
});
it('the line at the top says what matters most', async ({phone}) => {
  const app = await (await phone()).open();
  const line = () => app.text('#note');
  await app.see('#note', "Tap a county once you've seen its courthouse.");
  await app.mark('39001');
  await app.see('#note', '87 to go.');
  await app.give('#old', tempFile('few.json', visits(['39003', '39005', '39007', '39009'])));
  await app.see('#told', /added/);
  await app.see('#note', "5 visits aren't backed up. Back up");
  await app.page.evaluate(() => document.querySelector('#menuoff').click());
  await app.tap('#backup');
  assert.equal(await app.page.evaluate(() => document.activeElement.id), 'zip');
  await app.backup();
  await app.tap('#nearon');
  await app.see('#note', '83 to go.');
  await app.tap('#spot');
  await app.see('#note', 'Tap the map where you are. Cancel');
  await app.tap('#nopick');
  assert.equal(await line(), '83 to go.');
});
it('the goal can be yours or shared, and the count follows', async ({phone}) => {
  const app = await (await phone()).open();
  const on = () =>
    app.page.evaluate(() =>
      [...document.querySelectorAll('#goal button')].map(b => b.getAttribute('aria-pressed')),
    );
  assert.equal(await app.$('#goal').isVisible(), false);
  await app.mark('39001');
  await app.merge(tempFile('sam.json', visits(['39001', '39003'])), 'Sam');
  await app.see('#g-mine', '1 yours');
  await app.see('#g-all', '2 together');
  assert.deepEqual(await on(), ['true', 'false']);
  assert.deepEqual(
    [await app.color('39001'), await app.color('39003')],
    ['co both gold', 'co pal gold'],
  );
  await app.tap('#g-all');
  await app.count(2);
  assert.deepEqual(await on(), ['false', 'true']);
  await app.see('#note', '86 to go.');
  await app.tap('#pallist button[aria-label="Remove Sam"]');
  await app.yes();
  await app.count(1);
  assert.equal(await app.$('#goal').isVisible(), false);
  assert.equal(await app.color('39003'), 'co');
});
it('nothing is claimed before the visits have loaded', async ({phone}) => {
  const p = await phone();
  await p.addInitScript(() => {
    const real = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a) {
      const r = {};
      setTimeout(() => {
        const q = real.apply(this, a);
        for (const k of ['onsuccess', 'onerror', 'onupgradeneeded'])
          q[k] = e => {
            Object.defineProperty(r, 'result', {configurable: true, get: () => q.result});
            r[k]?.(e);
          };
      }, 1200);
      return r;
    };
  });
  const app = await p.open(false);
  await until(() => app.$('.co').count(), 88);
  assert.deepEqual(
    [await app.text('#note'), (await app.text('#count')).replace(/\s+/g, ' ')],
    ['Loading your visits…', '– of 88'],
  );
  await app.count(0);
});
it('if the county list cannot be reached, the app says so', async ({phone}) => {
  const p = await phone();
  await p.route('**/counties.json*', r => r.abort());
  const app = await p.open(false);
  await app.see('#note', "The map didn't load. Check your signal and open the app again.");
  await app.see('h1', 'Ohio courthouses');
});
it('if the map cannot be drawn, it says so, and the rest keeps going', async ({phone}) => {
  const p = await phone();
  await p.route('**/counties.json*', async r => {
    const j = await (await r.fetch()).json();
    delete j[24].center;
    await r.fulfill({json: j});
  });
  const app = await p.open(false);
  await app.see('.map .failed', /^The map stopped working\. Your visits are safe on this phone\./);
  await app.count(0);
  await app.mark('39001');
  await app.count(1);
  await app.see('#note', '87 to go.');
});
it('the header is there before the app has started', async ({phone}) => {
  const app = await (await phone({javaScriptEnabled: false}, null)).open(false);
  await app.see('h1', 'Ohio courthouses');
  await app.see('#screen', /Loading your visits…/);
});
it('zooming the map never moves the page', async ({phone}) => {
  // Safari keeps the page still by following something on it, and that must not be
  // a county that is getting bigger
  const app = await (await phone({permissions: ['geolocation'], geolocation: statehouse})).open();
  const at = () => app.page.evaluate(() => scrollY);
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.page.evaluate(() => scrollTo(0, 250));
  await until(at, 250);
  for (const s of ['#zin', '#zin', '#zout']) {
    await app.page.evaluate(s => document.querySelector(s).click(), s);
    await pause(120);
    assert.equal(await at(), 250, s);
  }
  await app.page.evaluate(() => {
    const s = document.querySelector('#slide');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, 80);
    s.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await app.see('#found', /within 80 miles/);
  await pause(120);
  assert.equal(await at(), 250, 'the distance');
});
it('a mouse that was let go somewhere else does not drag the map along', async ({phone}) => {
  const app = await (await phone(computer, null)).open();
  const send = (type, x, buttons) =>
    app.$('#map').evaluate(
      (m, [type, x, buttons]) => {
        const b = m.getBoundingClientRect();
        m.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 1,
            pointerType: 'mouse',
            buttons,
            clientX: b.x + x,
            clientY: b.y + 200,
          }),
        );
      },
      [type, x, buttons],
    );
  await app.$('#zin').click();
  await app.$('#zin').click();
  await send('pointerdown', 300, 1);
  await send('pointermove', 260, 1);
  await pause(60);
  const was = await view(app);
  await send('pointermove', 100, 0);
  await send('pointermove', 60, 0);
  await pause(60);
  assert.deepEqual(await view(app), was);
});
