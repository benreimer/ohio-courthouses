import assert from 'node:assert/strict';
import {ANDROID, it, pause, statehouse, until} from './phone.js';
const here = {permissions: ['geolocation'], geolocation: statehouse};
const focus = app => app.page.evaluate(() => document.activeElement.id);
const circle = app => app.$('#reachline').isVisible();
const size = app =>
  app.page.evaluate(
    () =>
      +document
        .querySelector('#map g')
        .getAttribute('transform')
        .match(/scale\((.*)\)/)[1],
  );
// a phone that answers when the test says so
/* global answer, refuse */
const slow = () => {
  Object.defineProperty(navigator, 'standalone', {value: true});
  navigator.geolocation.getCurrentPosition = (ok, no) => {
    self.answer = (lat, lng) => ok({coords: {latitude: lat, longitude: lng}});
    self.refuse = code => no({code});
  };
};

it('one tap shows what is near, closest first', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.mark('39041');
  await app.tap('#nearon');
  await app.see('#found', '17 courthouses within 50 miles of where you are, 16 not visited.');
  const r = await app.rows();
  assert.deepEqual(r.slice(0, 2), ['Franklin Under 1 mi', 'Delaware 24 mi']);
  assert.equal(r.length, 17);
  await app.see('#townhint', /^Near Columbus, found today at /);
  await app.county('39041');
  await app.see('#fact', /24 miles from where you are\.$/);
  await app.tap('#x');
  await app.tap('#nearoff');
  assert.equal((await app.rows()).length, 88);
});
it('a date is bold by itself, and quieter once a distance is above it', async ({phone}) => {
  const app = await (await phone(here)).open();
  const weight = () =>
    app.$('#rows [data-f="39041"] u').evaluate(e => +getComputedStyle(e).fontWeight);
  await app.mark('39041');
  assert.ok((await weight()) >= 600);
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  assert.equal(await weight(), 400);
  await app.tap('#nearoff');
  assert.ok((await weight()) >= 600);
});
it('the distance can be typed or slid', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.$('#miles').fill('30');
  await app.$('#miles').blur();
  await app.see('#found', /^6 courthouses within 30 miles/);
  assert.equal((await app.rows()).length, 6);
  await app.$('#slide').fill('100');
  assert.equal(await app.$('#miles').inputValue(), '100');
  await app.$('#miles').fill('999');
  await app.$('#miles').blur();
  assert.equal(await app.$('#miles').inputValue(), '300');
  assert.equal((await app.rows()).length, 88);
  await app.$('#miles').fill('');
  await app.$('#miles').blur();
  assert.equal(await app.$('#miles').inputValue(), '300');
});
it('it is still on after closing the app, and follows you when you come back', async ({phone}) => {
  const p = await phone(here);
  let app = await p.open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.$('#miles').fill('30');
  await app.$('#miles').blur();
  await until(
    async () => (await app.stored('settings')).find(s => s.id === 'near')?.value.miles,
    30,
  );
  const near = await until(
    () => size(app),
    k => k > 1.5,
  );
  await app.close();
  app = await p.open();
  await app.see('#found', /within 30 miles of where you are/);
  await until(() => size(app), near, 'the map is where it was');
  assert.equal(await circle(app), true);
  assert.equal((await app.rows())[0], 'Franklin Under 1 mi');
  await p.setGeolocation({latitude: 40.3, longitude: -83.07});
  await app.page.evaluate(() => {
    const d = Date.now;
    Date.now = () => d() + 120000;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await until(async () => (await app.rows())[0], 'Delaware Under 1 mi');
});
it('a town works as the starting point', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.$('#town').fill('findlay oh');
  await app.tap('#townhits li >> nth=0');
  await app.see('#found', /within 50 miles of Findlay/);
  assert.equal((await app.rows())[0], 'Hancock Under 1 mi');
  await app.see('#me', 'Use my location');
  await app.$('#town').fill('zzzz');
  await app.see('#townhits', /^No town by that name/);
  await app.$('#town').press('Escape');
  await app.see('#found', /of Findlay/);
  await app.$('#town').fill('lima');
  await app.$('#town').press('Enter');
  await app.see('#found', /of Lima/);
});
it('a tap on the map works as the starting point', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.tap('#spot');
  await app.see('#note', /^Tap the map where you are\./);
  await app.tap('#nopick');
  await app.see('#found', /where you are/);
  await app.tap('#spot');
  await until(() => app.page.evaluate(() => scrollY), 0);
  const [x, y] = await app.page.evaluate(() => {
    const d = document.querySelectorAll('.dot')[20];
    d.style.display = '';
    const b = d.getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  });
  await app.page.touchscreen.tap(x, y);
  await app.see('#found', /your spot near Delaware/);
  assert.equal(await app.$('#card').isVisible(), false);
});
it('a place that was tapped or typed stays, also when the app is opened again', async ({phone}) => {
  const p = await phone(here);
  let app = await p.open();
  const later = () =>
    app.page.evaluate(() => {
      const d = Date.now;
      Date.now = () => d() + 120000;
      self.looked = 0;
      const real = navigator.geolocation.getCurrentPosition;
      navigator.geolocation.getCurrentPosition = (...a) => {
        self.looked++;
        real.apply(navigator.geolocation, a);
      };
      document.dispatchEvent(new Event('visibilitychange'));
    });
  const stays = async place => {
    await app.see('#found', place);
    await later();
    await pause(400);
    assert.equal(await app.page.evaluate(() => self.looked), 0, 'nobody asked where the phone is');
    await app.see('#found', place);
  };
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.tap('#spot');
  await until(() => app.page.evaluate(() => scrollY), 0);
  const {x, y, width, height} = await app.$('path[data-f="39175"]').boundingBox();
  await app.page.touchscreen.tap(x + width / 2, y + height / 2);
  await stays(/your spot near /);
  await app.close();
  app = await p.open();
  await stays(/your spot near /);
  await app.$('#town').fill('lima');
  await app.tap('#townhits li >> nth=0');
  await stays(/of Lima/);
});
it('far from Ohio, the old starting point stays', async ({phone}) => {
  const p = await phone(here);
  const app = await p.open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await p.setGeolocation({latitude: 28.5, longitude: -81.4});
  await app.tap('#me');
  await app.see('#townhint', /long way from Ohio/);
  await app.see('#found', /^17/);
});
it('without permission, the other ways still work', async ({phone}) => {
  const app = await (
    await phone({}, () => {
      Object.defineProperty(navigator, 'standalone', {value: true});
      navigator.geolocation.getCurrentPosition = (a, b) => setTimeout(() => b({code: 1}), 50);
    })
  ).open();
  await app.tap('#nearon');
  await app.see('#townhint', /didn't allow it/);
  assert.equal(await app.$('#me').isEnabled(), true);
  await app.$('#town').fill('toledo');
  await app.tap('#townhits li >> nth=0');
  await app.see('#found', /of Toledo/);
});
it('says what is left, or what is closest', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.$('#miles').fill('1');
  await app.$('#miles').blur();
  await app.see('#found', '1 courthouse within 1 mile of where you are, none visited yet.');
  await app.mark('39049');
  await app.see('#found', '1 courthouse within 1 mile of where you are, already visited.');
  await app.tap('#t-todo');
  await app.see(
    '#none',
    /^Nothing left to visit in this range\. The closest one left is Delaware County, 24 miles away\.$/,
  );
});
it('turning near me on and off moves the focus with it, and the map with it', async ({phone}) => {
  const app = await (await phone(here)).open();
  assert.deepEqual([await size(app), await circle(app)], [1, false]);
  await app.tap('#nearon');
  await until(() => focus(app), 'nearin');
  await app.see('#found', /^17/);
  const wide = await until(
    () => size(app),
    k => k > 1.5,
  );
  assert.equal(await circle(app), true);
  await app.$('#miles').fill('20');
  await until(
    () => size(app),
    k => k > wide,
    'closer for a smaller circle',
  );
  await app.tap('#nearoff');
  await until(() => focus(app), 'nearon');
  assert.deepEqual([await size(app), await circle(app)], [1, false]);
  assert.equal(await app.$('#nearin').isVisible(), false);
});
it('the town box works from the keyboard, and shows where you are when it is left', async ({
  phone,
}) => {
  const app = await (await phone(here)).open();
  const chosen = () =>
    app.page.evaluate(() =>
      [...document.querySelectorAll('#townhits li')].findIndex(
        l => l.getAttribute('aria-selected') === 'true',
      ),
    );
  const box = app.$('#town');
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  assert.equal(await box.inputValue(), 'Where you are');
  await box.fill('new');
  await until(() => app.$('#townhits li').count(), 5);
  assert.deepEqual(
    [
      await chosen(),
      await box.getAttribute('aria-expanded'),
      await box.getAttribute('aria-activedescendant'),
    ],
    [0, 'true', 'townhit0'],
  );
  await box.press('ArrowDown');
  assert.equal(await chosen(), 1);
  await box.press('ArrowUp');
  await box.press('ArrowUp');
  assert.equal(await chosen(), 4);
  await box.press('Escape');
  assert.equal(await app.$('#townhits').isVisible(), false);
  assert.equal(await box.inputValue(), 'new');
  await box.press('Enter');
  await app.see('#found', /where you are/, 'nothing was chosen');
  await box.blur();
  assert.equal(await box.inputValue(), 'Where you are');
  await box.fill('new');
  const second = await app.text('#townhits li >> nth=1');
  await box.press('ArrowDown');
  await box.press('Enter');
  await app.see('#found', t => t.includes(`of ${second},`));
  assert.equal(await box.inputValue(), second);
  assert.notEqual(await focus(app), 'town', 'the keyboard goes away');
  await box.fill('');
  assert.equal(await app.$('#townhits').isVisible(), false);
});
it('while waiting for a tap, the map is plain and shows all of Ohio', async ({phone}) => {
  const app = await (await phone(here)).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  const near = await until(
    () => size(app),
    k => k > 1.5,
  );
  await app.county('39049');
  await app.tap('#x');
  await app.tap('#spot');
  await app.see('#spot', 'Cancel');
  assert.deepEqual(
    [await size(app), await circle(app), await app.$('.co.far').count()],
    [1, false, 0],
  );
  assert.equal((await app.rows()).length, 17, 'the list stays');
  await app.page.keyboard.press('Escape');
  await app.see('#spot', 'Tap the map');
  await until(() => size(app), near);
  assert.equal(await circle(app), true);
  await app.tap('#spot');
  await app.tap('#nearoff');
  assert.doesNotMatch(await app.text('#note'), /Tap the map/);
  assert.equal(await app.$('#card').isVisible(), false);
});
it('the open card makes way for a tap on the map', async ({phone}) => {
  const app = await (
    await phone({...here, viewport: {width: 1200, height: 900}, isMobile: false})
  ).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.county('39049');
  await app.tap('#spot');
  assert.equal(await app.$('#card').isVisible(), false);
  await app.see('#note', /^Tap the map/);
});
it('says when it is looking, and why it could not find you', async ({phone}) => {
  const app = await (await phone({}, slow)).open();
  await app.tap('#nearon');
  await app.see('#me', 'Finding you…');
  assert.equal(await app.$('#me').isDisabled(), true);
  assert.deepEqual(
    [
      await app.$('#townhint').isVisible(),
      await app.$('#crow').isVisible(),
      await app.text('#found'),
    ],
    [false, false, ''],
  );
  await app.page.evaluate(() => refuse(2));
  await app.see(
    '#townhint',
    "The phone couldn't find where you are. Try again outside, or type a town.",
  );
  await app.see('#me', 'Use my location');
  await app.tap('#me');
  await app.page.evaluate(() => answer(39.9612, -82.9988));
  await app.see('#found', /^17/);
  await app.see('#me', 'Update my location');
  await app.tap('#nearoff');
  await app.tap('#nearon');
  await app.see('#me', 'Finding you…', 'looks again when turned back on');
  await app.page.evaluate(() => refuse(1));
  await app.see('#townhint', /didn't allow it/);
  await app.see('#found', /^17/, 'the old place is still used');
  await app.tap('#spot');
  await app.tap('#spot');
  const [x, y] = await app.page.evaluate(() => {
    const b = document.querySelector('#map').getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  });
  await app.tap('#spot');
  await until(() => app.page.evaluate(() => scrollY), 0);
  await app.page.touchscreen.tap(x, y > 0 ? y : 250);
  await app.see('#found', /your spot near/);
  assert.equal(await app.$('#townhint').isVisible(), false, 'an old problem is forgotten');
});
it('choosing the same town again also ends the problem', async ({phone}) => {
  const app = await (await phone({}, slow)).open();
  const lima = async () => {
    await app.$('#town').fill('lima');
    await app.$('#town').press('Enter');
    await app.see('#found', /of Lima/);
  };
  await app.tap('#nearon');
  await app.see('#me', 'Finding you…');
  await app.page.evaluate(() => refuse(1));
  await app.see('#townhint', /didn't allow it/);
  await lima();
  assert.equal(await app.$('#townhint').isVisible(), false);
  await app.tap('#me');
  await app.page.evaluate(() => refuse(2));
  await app.see('#townhint', /couldn't find where you are/);
  await lima();
  await until(() => app.$('#townhint').isVisible(), false);
});
it('a phone that cannot tell where it is says so', async ({phone}) => {
  const app = await (
    await phone({}, () => {
      Object.defineProperty(navigator, 'standalone', {value: true});
      Object.defineProperty(navigator, 'geolocation', {value: undefined});
    })
  ).open();
  await app.tap('#nearon');
  await app.see('#townhint', "This browser can't read your location. Type a town or tap the map.");
});
it('coming back only looks again if the phone will not ask, and says nothing if it fails', async ({
  phone,
}) => {
  // not an iPhone, which can't say so once the app has been opened anew. check-in.test.js has that
  const p = await phone({userAgent: ANDROID}, slow);
  const app = await p.open();
  await app.tap('#nearon');
  await app.page.evaluate(() => answer(39.9612, -82.9988));
  await app.see('#found', /^17/);
  const back = state =>
    app.page.evaluate(state => {
      self.later ??= (() => {
        const d = Date.now;
        Date.now = () => d() + 120000;
        return true;
      })();
      navigator.permissions.query = async () => ({state});
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await back('prompt');
  await pause(150);
  assert.equal(await app.text('#me'), 'Update my location');
  await back('granted');
  await app.see('#me', 'Finding you…');
  await app.page.evaluate(() => refuse(2));
  await app.see('#me', 'Update my location');
  await app.see('#townhint', /^Near Columbus, found/);
});
it('a small move keeps the zoom', async ({phone}) => {
  const p = await phone(here);
  const app = await p.open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.tap('#zin');
  const k = await size(app);
  await p.setGeolocation({...statehouse, latitude: statehouse.latitude + 0.001});
  await app.tap('#me');
  await until(
    async () => (await app.stored('settings')).find(s => s.id === 'near')?.value.lat,
    +(statehouse.latitude + 0.001).toFixed(5),
  );
  assert.equal(await size(app), k);
  await p.setGeolocation({latitude: 40.3, longitude: -83.07});
  await app.tap('#me');
  await until(
    () => size(app),
    n => n !== k,
  );
});
it('a town chosen while the phone is still looking is kept, and so is turning near me off', async ({
  phone,
}) => {
  const app = await (await phone({}, slow)).open();
  await app.tap('#nearon');
  await app.see('#me', 'Finding you…');
  await app.$('#town').fill('lima');
  await app.$('#town').press('Enter');
  await app.see('#found', /of Lima/);
  await app.page.evaluate(() => answer(39.9612, -82.9988));
  await app.see('#me', 'Use my location');
  await app.see('#found', /of Lima/);
  await app.tap('#me');
  await app.tap('#nearoff');
  await app.page.evaluate(() => answer(39.9612, -82.9988));
  await pause(150);
  assert.equal(await app.$('#nearin').isVisible(), false);
  assert.equal((await app.rows()).length, 88);
});
it('if near me cannot be drawn, it says so, and the list and the card keep going', async ({
  phone,
}) => {
  const app = await (await phone(here)).open();
  await app.page.evaluate(() => {
    Date.prototype.toLocaleTimeString = () => {
      throw new Error('made up');
    };
  });
  await app.tap('#nearon');
  await app.see('#near .failed', /^Near me stopped working\./);
  await app.mark('39049');
  await app.count(1);
});
it('opening the app moves nothing, and coming straight back does not look again', async ({
  phone,
}) => {
  const p = await phone({}, slow);
  let app = await p.open();
  await app.tap('#nearon');
  await app.page.evaluate(() => answer(39.9612, -82.9988));
  await app.see('#found', /^17/);
  await until(
    async () => (await app.stored('settings')).find(s => s.id === 'near')?.value.lat,
    39.9612,
  );
  await app.close();
  app = await p.open();
  await app.see('#found', /^17/);
  assert.equal(await focus(app), '', 'nothing has the focus');
  await app.page.evaluate(() => {
    navigator.permissions.query = async () => ({state: 'granted'});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await pause(200);
  assert.equal(await app.text('#me'), 'Update my location');
});
it('a town is still there when near me is turned back on', async ({phone}) => {
  const app = await (await phone({}, slow)).open();
  await app.tap('#nearon');
  await app.$('#town').fill('lima');
  await app.$('#town').press('Enter');
  await app.page.evaluate(() => refuse(2));
  await app.see('#me', 'Use my location');
  await app.tap('#nearoff');
  await app.tap('#nearon');
  await app.see('#found', /of Lima/);
  await pause(100);
  assert.equal(await app.text('#me'), 'Use my location', 'the phone is not asked');
});
it('Tap the map goes up to the map, and Escape in the town list leaves the card open', async ({
  phone,
}) => {
  const app = await (
    await phone({...here, viewport: {width: 1200, height: 900}, isMobile: false, hasTouch: true})
  ).open();
  await app.tap('#nearon');
  await app.see('#found', /^17/);
  await app.county('39049');
  await app.$('#town').fill('new');
  await until(() => app.$('#townhits li').count(), 5);
  await app.$('#town').press('Escape');
  assert.deepEqual(
    [await app.$('#townhits').isVisible(), await app.$('#card').isVisible()],
    [false, true],
  );
  await app.$('#town').press('Escape');
  assert.equal(await app.$('#card').isVisible(), false);
  const small = await (await phone(here)).open();
  await small.tap('#nearon');
  await small.see('#found', /^17/);
  await small.page.evaluate(() => {
    scrollTo(0, 500);
  });
  assert.ok((await small.page.evaluate(() => scrollY)) > 200);
  await small.page.evaluate(() => document.querySelector('#spot').click());
  await until(() => small.page.evaluate(() => scrollY), 0);
});
