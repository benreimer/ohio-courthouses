// The county card in detail: what is kept, what is forgotten, and where the focus goes.
import assert from 'node:assert/strict';
import {day, it, pause, tempFile, until} from './phone.js';
const focus = app =>
  app.page.evaluate(
    () =>
      document.activeElement.dataset.f ||
      (document.activeElement.dataset.p && 'photo') ||
      document.activeElement.id,
  );
// without touching the screen, so nothing loses focus first
const row = (app, f) =>
  app.page.evaluate(f => document.querySelector(`#rows [data-f="${f}"]`).click(), f);
const box = (app, s) =>
  app.$(s).evaluate(e => {
    const r = e.getBoundingClientRect();
    return {top: r.top, bottom: r.bottom, height: r.height};
  });

it('a note being typed goes to its own county when another one is opened', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39001');
  await app.mark('39049', 'Domed');
  await app.county('39001');
  await app.$('#notes').fill('For Adams');
  await row(app, '39049');
  await app.see('#who', 'Franklin County Courthouse');
  assert.equal(await app.$('#notes').inputValue(), 'Domed');
  await until(async () => (await app.visit('39001')).notes, 'For Adams', 'saved', 900);
  await pause(1400);
  assert.equal((await app.visit('39049')).notes, 'Domed');
  assert.equal(await app.$('#notes').inputValue(), 'Domed');
});
it('a date that was not used, and a question that was not answered, are forgotten', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  const date = () => app.$('#date').inputValue();
  await app.county('39049');
  await app.$('#date').fill('2020-07-04');
  await app.tap('#x');
  await app.county('39049');
  assert.equal(await date(), day);
  await app.$('#date').fill('2020-07-04');
  await row(app, '39049');
  await until(date, day, 'the same county again');
  await app.tap('#mark');
  await app.addPhotos('pic1.jpg');
  await app.tap('#drop');
  await until(() => app.$('#ask').isVisible(), true);
  await row(app, '39049');
  await until(() => app.$('#ask').count(), 0);
  await app.see('#say', 'Saved.');
  await app.count(1);
});
it('a missing or future date is never marked', async ({phone}) => {
  const app = await (await phone()).open();
  await app.county('39049');
  await app.$('#date').fill('2199-01-01');
  await app.see('#say', "Pick a date that isn't in the future.");
  await app.tap('#mark');
  await app.$('#date').fill('');
  await app.see('#say', 'Pick a date.');
  await app.tap('#mark');
  await app.count(0);
  assert.equal(await app.visit('39049'), undefined);
  await app.$('#date').fill('2020-07-04');
  await app.see('#say', '');
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  assert.equal(await app.$('#date').inputValue(), '2020-07-04');
});
it('undo is offered until something else is done with the card', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.county('39049');
  await app.tap('#drop');
  await app.see('#ask', /You can undo this right after\./);
  await app.yes();
  await app.see('#say', 'Visit removed. Undo');
  assert.equal(await app.$('#more').isVisible(), false);
  await app.$('#date').fill('2020-07-04');
  await app.see('#say', '');
  await app.tap('#x');
  await app.county('39049');
  await app.see('#say', '');
  assert.equal(await app.$('#mark').isVisible(), true);
});
it('Escape closes the photo first and then the card, and the focus goes back each time', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.county('39049');
  await app.addPhotos('pic1.jpg', 'pic2.jpg');
  await until(() => app.pictures('#pics'), 2);
  assert.deepEqual(
    await app.page.evaluate(() =>
      [...document.querySelectorAll('#pics button')].map(b => b.getAttribute('aria-label')),
    ),
    ['Photo 1 of 2', 'Photo 2 of 2'],
  );
  await app.tap('#pics button >> nth=1');
  await until(() => focus(app), 'big');
  assert.equal(await app.$('#bigimg').getAttribute('alt'), 'Photo 2 of 2');
  await app.tap('#bin');
  await until(() => app.$('#ask').isVisible(), true);
  await app.page.keyboard.press('Escape');
  await until(() => app.$('#ask').count(), 0, 'the question first');
  assert.equal(await app.$('#big').isVisible(), true);
  assert.equal(await app.page.evaluate(() => !!document.activeElement.closest('#big')), true);
  await app.page.keyboard.press('Escape');
  assert.equal(await app.$('#big').isVisible(), false);
  assert.equal(await app.$('#card').isVisible(), true);
  assert.equal(await focus(app), 'photo');
  await app.tap('#pics button >> nth=1');
  await app.tap('#bin');
  await app.yes();
  await until(() => app.$('#pics button').count(), 1);
  assert.equal(await focus(app), 'card', 'its button is gone');
  await app.page.keyboard.press('Escape');
  assert.equal(await app.$('#card').isVisible(), false);
  assert.equal(await focus(app), '39049');
});
it('with a keyboard, nothing behind an open photo can be reached', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.county('39049');
  await app.addPhotos('pic1.jpg', 'pic2.jpg');
  await until(() => app.pictures('#pics'), 2);
  await app.tap('#pics button >> nth=0');
  await until(() => focus(app), 'big');
  const been = new Set();
  const at = () =>
    app.page.evaluate(() =>
      document.activeElement === document.body
        ? 'none'
        : document.activeElement.closest('#big')
          ? document.activeElement.id
          : 'behind: ' + (document.activeElement.id || document.activeElement.tagName),
    );
  for (const key of ['Tab', 'Shift+Tab'])
    for (let i = 0; i < 9; i++) {
      await app.page.keyboard.press(key);
      been.add(await at());
    }
  been.delete('none');
  been.delete('big');
  assert.deepEqual([...been].sort(), ['bin', 'shut']);
  assert.deepEqual(
    await app.page.evaluate(() => {
      const r = document.getElementById('big').getBoundingClientRect();
      return [r.x, r.y, r.width, r.height];
    }),
    [0, 0, 390, 760],
    'it covers the whole screen',
  );
  await app.page.touchscreen.tap(195, 300);
  assert.equal(await app.$('#big').isVisible(), true, 'a tap on the photo does not close it');
  await app.tap('#shut');
  await until(() => app.$('#big').count(), 0);
  assert.equal(await focus(app), 'photo');
  await app.page.evaluate(() => {
    document.activeElement.blur();
    document.querySelectorAll('#pics button')[1].click();
  });
  await until(() => focus(app), 'big');
  await app.tap('#shut');
  await until(
    () => app.page.evaluate(() => document.activeElement.getAttribute('aria-label')),
    'Photo 2 of 2',
    'also on a phone that does not focus what is tapped',
  );
});
it('photos go to the county they were added to, even if another is open by then', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39097');
  await app.mark('39049');
  await app.county('39097');
  await app.page.evaluate(() => {
    const real = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise(ok => setTimeout(ok, 700));
      return real.call(this);
    };
  });
  await app.give(
    '#file',
    ['pic1.jpg', 'pic2.jpg'].map(f => new URL('../fixtures/' + f, import.meta.url).pathname),
  );
  await app.see('#pics', /Saving…/);
  await app.tap('#x');
  await app.county('39049');
  await until(async () => (await app.visit('39097')).photoIds.length, 2);
  assert.deepEqual((await app.visit('39049')).photoIds, []);
  assert.equal(await app.$('#pics button').count(), 0);
  await app.tap('#x');
  await app.county('39097');
  await until(() => app.pictures('#pics'), 2);
  assert.doesNotMatch(await app.text('#pics'), /Saving/);
});
it('a photo that is no longer on the phone says so', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.mark('39097');
  await app.county('39097');
  await app.addPhotos('pic1.jpg');
  await app.page.evaluate(
    () =>
      new Promise(ok => {
        const r = indexedDB.open('courthouses');
        r.onsuccess = () => {
          const t = r.result.transaction('photos', 'readwrite');
          t.objectStore('photos').clear();
          t.oncomplete = () => {
            r.result.close();
            ok();
          };
        };
      }),
  );
  await app.close();
  app = await p.open();
  await app.county('39097');
  await app.see('#pics', /Photo not available/);
  await app.page.evaluate(
    id =>
      new Promise(ok => {
        const r = indexedDB.open('courthouses');
        r.onsuccess = () => {
          const t = r.result.transaction('photos', 'readwrite');
          t.objectStore('photos').put({
            id,
            type: 'image/jpeg',
            data: new Uint8Array([1, 2, 3]).buffer,
          });
          t.oncomplete = () => {
            r.result.close();
            ok();
          };
        };
      }),
    (await app.visit('39097')).photoIds[0],
  );
  await app.tap('#x');
  await app.county('39097');
  await until(
    async () => [await app.$('#pics button img').count(), await app.text('#pics button')],
    [0, 'Photo not available'],
    'there, but not a picture',
  );
});
it('a card opened before the visits have loaded waits for them', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.mark('39049', 'Domed');
  await app.close();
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
      }, 1500);
      return r;
    };
  });
  app = await p.open(false);
  await app.county('39049');
  await app.see('#say', 'Loading your visits…');
  assert.deepEqual(
    [
      await app.$('#mark').isDisabled(),
      await app.$('#date').isDisabled(),
      await app.$('#old').isDisabled(),
      await app.$('#pal').isDisabled(),
    ],
    [true, true, true, true],
  );
  await app.see('#say', 'Saved.');
  assert.equal(await app.$('#notes').inputValue(), 'Domed');
  assert.equal(await app.$('#drop').isEnabled(), true);
});
it('the page makes room for the card, and a county tapped on the map stays in view', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  const room = () =>
    app.page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.body).paddingBottom)));
  assert.equal(await room(), 0);
  await app.county('39041');
  await until(room, Math.round((await box(app, '#card')).height));
  await app.tap('#x');
  assert.equal(await room(), 0);
  await app.page.evaluate(() => scrollTo(0, 0));
  const c = await box(app, 'path[data-f="39087"]');
  const x = await app.$('path[data-f="39087"]').evaluate(e => {
    const r = e.getBoundingClientRect();
    return r.x + r.width / 2;
  });
  await app.page.touchscreen.tap(x, (c.top + c.bottom) / 2);
  await app.see('#who', 'Lawrence County Courthouse');
  await until(
    async () => (await box(app, '#pick')).bottom <= (await box(app, '#card')).top,
    true,
    'not hidden by the card',
  );
  assert.notEqual(await focus(app), 'card', 'a tap on the map does not move the focus');
});
it('the card says who else has been, and when', async ({phone}) => {
  const app = await (await phone()).open();
  const v = (fips, visitedOn, notes = '') => ({fips, visitedOn, notes});
  await app.merge(tempFile('sam.json', {visits: [v('39049', '2026-01-05', 'Two\nlines')]}), 'Sam');
  await app.county('39049');
  const said = async () => (await app.text('#pals')).replace(/\n+/g, '\n');
  await until(said, "A friend's visit\nSam, Jan 5, 2026\nTwo\nlines");
  await app.merge(tempFile('kit.json', {visits: [v('39049', '2026-02-06')]}), 'Kit');
  await app.$('#menuoff').tap();
  await until(said, "Friends' visits\nSam, Jan 5, 2026\nTwo\nlines\nKit, Feb 6, 2026");
  await app.tap('#x');
  await app.county('39001');
  assert.equal(await app.$('#pals').isVisible(), false);
});
const fill = app =>
  app.page.evaluate(() => {
    for (const what of ['put', 'delete']) {
      self['real' + what] = IDBObjectStore.prototype[what];
      IDBObjectStore.prototype[what] = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    }
  });
const clear = app =>
  app.page.evaluate(() => {
    for (const what of ['put', 'delete']) IDBObjectStore.prototype[what] = self['real' + what];
  });
it('a note that did not fit is saved with the next thing that does, not lost', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049', 'Old');
  await app.county('39049');
  await fill(app);
  await app.$('#notes').fill('Do not lose me');
  await app.$('#notes').blur();
  await app.see('#say', /out of storage/);
  await clear(app);
  await app.$('#date').fill('2024-05-11');
  await app.$('#date').blur();
  await until(async () => {
    const v = await app.visit('39049');
    return [v.visitedOn, v.notes];
  }, ['2024-05-11', 'Do not lose me']);
  assert.equal(await app.$('#notes').inputValue(), 'Do not lose me');
  await app.see('#say', 'Saved.');
});
it('a visit that could not be removed is not called removed', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39041');
  await app.county('39041');
  await fill(app);
  await app.tap('#drop');
  await app.yes();
  await app.see('#say', /out of storage/);
  await app.count(1);
  await clear(app);
  await app.tap('#seen');
  await until(() => app.visit('39041-2'), Boolean);
  await app.see('#say', 'Saved.');
});
it('if the card cannot be drawn, it says so, can be closed, and the rest keeps going', async ({
  phone,
}) => {
  const p = await phone();
  await p.addInitScript(() => {
    const real = Date.prototype.toLocaleDateString;
    Date.prototype.toLocaleDateString = function (...a) {
      if (this.getFullYear() === 1999) throw new Error('made to fail');
      return real.apply(this, a);
    };
  });
  const app = await p.open();
  await app.merge(
    tempFile('sam.json', {visits: [{fips: '39049', visitedOn: '1999-01-05'}]}),
    'Sam',
  );
  await app.county('39049');
  await app.see(
    '#card .failed',
    /^The card stopped working\. Your visits are safe on this phone\./,
  );
  await app.tap('#x');
  assert.equal(await app.$('#card').isVisible(), false);
  await app.mark('39001');
  await app.count(1);
});
it('an app left open past midnight knows the new day when it is looked at again', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.county('39049');
  assert.equal(await app.$('#date').inputValue(), day);
  const tomorrow = await app.page.evaluate(() => {
    const Real = Date;
    const late = 86400000;
    globalThis.Date = class extends Real {
      constructor(...a) {
        if (a.length) super(...a);
        else super(Real.now() + late);
      }
      static now() {
        return Real.now() + late;
      }
    };
    document.dispatchEvent(new Event('visibilitychange'));
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
      .map(n => String(n).padStart(2, '0'))
      .join('-');
  });
  assert.notEqual(tomorrow, day);
  await until(() => app.$('#date').inputValue(), tomorrow);
  assert.equal(await app.$('#date').getAttribute('max'), tomorrow);
  await app.tap('#mark');
  await until(async () => (await app.visit('39049'))?.visitedOn, tomorrow);
});
