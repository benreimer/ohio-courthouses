// Your numbers and badges: the panel, a new badge on the card, and the picture that is shared.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {day, it, loseSignal, tempFile, until, VERSION} from './phone.js';
const buildings = JSON.parse(
  fs.readFileSync(new URL('../../app/public/courthouses.json', import.meta.url), 'utf8'),
);
const codes = buildings.map(b => b.fips);
const shown = app => app.$('#numbers').count();
// a file with the first so many counties, all visited on that day
const some = (n, visitedOn = '2026-03-01') =>
  tempFile('visits.json', {visits: codes.slice(0, n).map(fips => ({fips, visitedOn}))});
async function bring(app, file) {
  await app.give('#old', file);
  await app.see('#told', /visits? added\.$/);
  await app.tap('#menuoff');
}
async function open(app) {
  await app.tap('#count button');
  await until(() => shown(app), 1);
}
const close = async app => {
  await app.$('#numbersoff').tap();
  await until(() => shown(app), 0);
};
const got = app => app.$('#badges .got b').allInnerTexts();
const shares = app => app.page.evaluate(() => self.shared.length);

it('the visit that earns a badge says so on its card, with a button that shares it', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.county('39049');
  assert.equal(await app.$('#earned .badge').count(), 0);
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  await app.see('#earned', /^New badge\s+1\s+First courthouse\s+\w{3} \d+, \d{4}\s+Share$/);
  await app.tap('#earned button');
  await until(() => shares(app), 1);
  const {name, type} = await app.page.evaluate(() => ({
    name: self.shared[0].name,
    type: self.shared[0].type,
  }));
  assert.deepEqual([name, type], ['ohio-courthouses-first.png', 'image/png']);
  // it was news once
  await app.tap('#x');
  await app.county('39049');
  await app.see('#say', 'Saved.');
  assert.equal(await app.$('#earned .badge').count(), 0);
  const [say, more] = await Promise.all(['#say', '#more'].map(s => app.$(s).boundingBox()));
  const space = more.y - say.y - say.height;
  assert.ok(space < 14, `no space is kept for the next one, but there are ${space} points`);
});
it('taking the visit back takes the badge back', async ({phone}) => {
  const app = await (await phone()).open();
  await app.county('39049');
  await app.tap('#mark');
  await until(() => app.$('#earned .badge').count(), 1);
  await app.tap('#drop');
  await app.yes();
  await until(() => app.$('#earned .badge').count(), 0);
  await app.tap('#back');
  await until(() => app.$('#earned .badge').count(), 1);
  await app.tap('#drop');
  await app.yes();
  await app.tap('#x');
  await open(app);
  assert.deepEqual(await got(app), []);
});
it('two badges from one visit are both there', async ({phone}) => {
  const app = await (await phone()).open();
  // four of them today, so the tenth is also the fifth in one day
  const visits = codes
    .slice(0, 9)
    .map((fips, i) => ({fips, visitedOn: i < 4 ? day : `2026-02-0${i}`}));
  await bring(app, tempFile('visits.json', {visits}));
  await app.county(codes[9]);
  await app.tap('#mark');
  await app.see('#earned', /^New badges\b[^]*Ten courthouses[^]*Five in one day/);
  assert.equal(await app.$('#earned .badge').count(), 2);
});
it('a change of the date can earn one too', async ({phone}) => {
  const app = await (await phone()).open();
  await bring(app, some(4, '2026-02-02'));
  await app.county(codes[4]);
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  assert.equal(await app.$('#earned .badge').count(), 0);
  await app.$('#date').fill('2026-02-02');
  await app.$('#date').blur();
  await app.see('#earned', /Five in one day\s+Feb 2, 2026/);
});
it('a visit that could not be saved earns nothing', async ({phone}) => {
  const app = await (await phone()).open();
  await app.county('39049');
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await app.tap('#mark');
  await app.see('#say', /^That didn't save/);
  await until(() => app.$('#earned .badge').count(), 0);
});
it('checking in from the line at the top can earn one', async ({phone}) => {
  const at = {latitude: 39.95504, longitude: -82.99933, accuracy: 20};
  const app = await (await phone({permissions: ['geolocation'], geolocation: at})).open();
  await app.tap('#offer');
  await app.tap('#menuoff');
  await app.tap('#checkin');
  await app.see('#who', 'Franklin County Courthouse');
  await app.see('#earned', /First courthouse/);
});
it('so can a stop that is marked on a trip', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await app.tap('#nextopen');
  await app.tap('#mark');
  await app.see('#earned', /First courthouse/);
  await app.tap('#earned button');
  await until(() => shares(app), 1);
});
it('the count at the top opens your numbers, and closing them leaves everything as it was', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await bring(app, some(22));
  await open(app);
  await app.page.getByRole('dialog', {name: 'Your numbers'}).waitFor();
  assert.match(await app.text('#tiles'), /Visited\s+22 of 88\s+66 to go\s+Most in one day\s+22\b/);
  const bars = (await app.$('.bars').first().innerText()).replace(/\s+/g, ' ');
  assert.match(bars, /^Central \d+ of 14 Northeast \d+ of 19 Northwest \d+ of 20 Southeast/);
  const wide = await app
    .$('.bars u')
    .evaluateAll(all =>
      all.map(u => u.getBoundingClientRect().width / u.parentElement.getBoundingClientRect().width),
    );
  const [, n] = bars.match(/^Central (\d+)/);
  assert.ok(Math.abs(wide[0] - n / 14) < 0.03, `the bar says ${wide[0]}, and not ${n} of 14`);
  assert.deepEqual(await got(app), [
    'First courthouse',
    'Ten courthouses',
    'A quarter of Ohio',
    'Five in one day',
  ]);
  assert.equal(await app.$('#badges .badge').count(), 16);
  assert.equal(await app.$('#badges button').count(), 4, 'only an earned one can be shared');
  for (const shut of [
    () => app.$('#numbersoff').tap(),
    () => app.page.keyboard.press('Escape'),
    () => app.page.touchscreen.tap(195, 20),
  ]) {
    if (!(await shown(app))) await open(app);
    await shut();
    await until(() => shown(app), 0);
    assert.equal(
      await app.page.evaluate(() => document.activeElement.closest('#count')?.id),
      'count',
      'back to where it was opened from',
    );
  }
});
it('the menu opens them too, and is still there afterwards', async ({phone}) => {
  const app = await (await phone()).open();
  await app.tap('#shownumbers');
  await until(() => shown(app), 1);
  await app.see('#nonumbers', 'Mark your first visit, and your numbers start here.');
  assert.equal(await app.$('#badges .badge').count(), 16);
  assert.deepEqual(await got(app), []);
  await app.look('with no visits yet');
  await close(app);
  assert.equal(await app.$('#menubox').isVisible(), true);
  assert.equal(await app.page.evaluate(() => document.activeElement.id), 'shownumbers');
  await app.tap('#menuoff');
});
it('a badge is shared as a square picture, and the phone can ask for a second tap', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await bring(app, some(44, '2026-11-05'));
  await open(app);
  const half = app.$('#badges .got').filter({hasText: 'Halfway'});
  const press = () => half.getByRole('button', {name: 'Share Halfway'}).tap();
  await app.page.evaluate(() => (self.shareFails = 'AbortError'));
  await press();
  await until(() => app.page.evaluate(() => self.shareFails), '');
  await until(() => half.getByRole('button').isEnabled(), true);
  assert.equal(await shares(app), 0);
  assert.equal(await half.getByRole('status').innerText(), '', 'closing the sheet is fine');
  await app.page.evaluate(() => (self.shareFails = 'NotAllowedError'));
  await press();
  await until(
    () => half.getByRole('status').innerText(),
    'The picture is ready. Tap Share once more.',
  );
  await app.look('with the second tap');
  await press();
  await until(() => shares(app), 1);
  await until(() => half.getByRole('status').innerText(), '');
  // a phone that turns it down twice gets it as a download
  await app.page.evaluate(() => (self.shareFails = 'NotAllowedError'));
  await press();
  await until(() => half.getByRole('status').innerText(), /once more/);
  await app.page.evaluate(() => (self.shareFails = 'NotAllowedError'));
  const [file] = await Promise.all([app.page.waitForEvent('download'), press()]);
  assert.equal(file.suggestedFilename(), 'ohio-courthouses-half.png');
  const seen = await app.page.evaluate(async () => {
    const image = await createImageBitmap(self.shared[0]);
    const pen = Object.assign(document.createElement('canvas'), {
      width: image.width,
      height: image.height,
    }).getContext('2d');
    pen.drawImage(image, 0, 0);
    const color = (x, y) => [...pen.getImageData(x, y, 1, 1).data.slice(0, 3)].join();
    // how many rows have something white in them, from one height to another
    const white = (from, to) => {
      const {data} = pen.getImageData(0, from, image.width, to - from);
      let rows = 0;
      for (let y = 0; y < to - from; y++)
        for (let x = 0; x < image.width; x++)
          if (data[(y * image.width + x) * 4] > 250 && data[(y * image.width + x) * 4 + 1] > 250) {
            rows++;
            break;
          }
      return rows;
    };
    return {
      size: [image.width, image.height],
      corner: color(20, 20),
      ring: color(540, 340 - 203),
      badge: color(540, 340 - 165),
      title: white(600, 720),
      fact: white(730, 780),
    };
  });
  assert.deepEqual(seen.size, [1080, 1080]);
  assert.deepEqual(
    [seen.corner, seen.ring, seen.badge],
    ['27,63,149', '255,215,106', '255,255,255'],
  );
  assert.ok(seen.title > 40, 'the title is there');
  assert.ok(seen.fact > 20, 'and what it is for');
});
it('a picture that cannot be made is told, and can be tried again', async ({phone}) => {
  const app = await (await phone()).open();
  await bring(app, some(1));
  await open(app);
  await app.page.evaluate(() => {
    const real = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (ok) {
      HTMLCanvasElement.prototype.toBlob = real;
      ok(null);
    };
  });
  await app.$('#badges .got button').tap();
  await until(
    () => app.$('#badges .got').getByRole('status').innerText(),
    "This phone couldn't make the picture.",
  );
  await app.$('#badges .got button').tap();
  await until(() => shares(app), 1);
});
it('a restored backup brings its badges back quietly, also with a card open', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.county('39175');
  await app.give('#old', some(12));
  await app.see('#told', '12 visits added.');
  await app.tap('#menuoff');
  assert.equal(await app.$('#card').isVisible(), true);
  assert.equal(await app.$('#earned .badge').count(), 0);
  await app.tap('#x');
  await app.close();
  app = await p.open();
  await until(
    () => app.page.evaluate(() => caches.keys()),
    k => k.includes(VERSION),
  );
  await app.close();
  loseSignal();
  app = await p.open();
  await open(app);
  assert.deepEqual(
    await got(app),
    ['First courthouse', 'Ten courthouses', 'Five in one day'],
    'also without a signal',
  );
});
it("friends' visits count for nobody's numbers but their own", async ({phone}) => {
  const app = await (await phone()).open();
  await app.merge(some(30), 'Sam');
  await app.tap('#menuoff');
  await app.tap('#g-all');
  await app.count(30);
  await app.county('39175');
  await app.tap('#mark');
  await app.see('#earned', /First courthouse/);
  await app.tap('#x');
  await open(app);
  assert.match(await app.text('#tiles'), /Visited\s+1 of 88/);
  assert.match(await app.text('#onlyyours'), /^Only your own visits/);
  assert.deepEqual(await got(app), ['First courthouse']);
});
it('ten courthouses with a photo are a badge', async ({phone}) => {
  const app = await (await phone()).open();
  await bring(app, some(1));
  await app.county(codes[0]);
  await app.addPhotos('pic1.jpg');
  await app.tap('#x');
  await open(app);
  const photos = app.$('#badges .badge').filter({hasText: 'Photos at ten courthouses'});
  assert.match(await photos.innerText(), /1 of 10/);
});
it('every badge fits a small phone, and is easy to tap', async ({phone}) => {
  const app = await (await phone({viewport: {width: 320, height: 568}})).open();
  await open(app);
  for (const text of ['Still to see: Champaign', 'Five in one day', 'Three quarters']) {
    await app.$('#badges .badge').filter({hasText: text}).scrollIntoViewIfNeeded();
    await app.look(`at ${text}`);
  }
  await close(app);
  await bring(app, some(88));
  await open(app);
  assert.equal((await got(app)).length, 15, 'all but the photos');
  for (const s of ['#numbersoff', '#badges .got button']) {
    const {width, height} = await app.$(s).first().boundingBox();
    assert.ok(width >= 44 && height >= 44, `${s}: ${width} by ${height}`);
  }
  await app.$('#badges .badge').last().scrollIntoViewIfNeeded();
  await app.look('at the last badge');
  await close(app);
  const {width, height} = await app.$('#count button').boundingBox();
  assert.ok(width >= 44 && height >= 44, `the count: ${width} by ${height}`);
});
it('on a computer your numbers are in the middle, and Share downloads the picture', async ({
  phone,
}) => {
  const p = await phone(
    {
      viewport: {width: 1200, height: 800},
      isMobile: false,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    },
    null,
  );
  const app = await p.open();
  await bring(app, some(1));
  await open(app);
  const box = await app.$('#numbers').boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - 600) < 12 && box.width < 560, JSON.stringify(box));
  const [file] = await Promise.all([
    app.page.waitForEvent('download'),
    app.$('#badges .got button').tap(),
  ]);
  assert.equal(file.suggestedFilename(), 'ohio-courthouses-first.png');
});
