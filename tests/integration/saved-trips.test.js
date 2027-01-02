// Saved trips: keeping one under a name, finding it again, what has been visited
// since, renaming and removing it.
import assert from 'node:assert/strict';
import {it, loseSignal, site, tempFile, until} from './phone.js';
const focus = app => app.page.evaluate(() => document.activeElement.id);
const tidy = t => t.replace(/\s+/g, ' ').trim();
const month = new Date().toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
const list = async app => {
  await app.tap('#plan');
  await app.see('#trip h2', 'Trips');
  return (await app.$('#mytrips li > button').allInnerTexts()).map(tidy);
};
const reopen = (app, name) => app.$('#mytrips li > button').filter({hasText: name}).tap();
const kept = async app =>
  (await app.stored('settings')).filter(s => s.id.startsWith('t-')).map(s => s.value);
async function save(app, name) {
  await app.tap('#keep');
  await app.$('#ownname').fill(name);
  await app.tap('#ownok');
  await app.see('#trip h2', name);
}
const fill = app =>
  app.page.evaluate(() => {
    const real = (self.realPut = IDBObjectStore.prototype.put);
    IDBObjectStore.prototype.put = function (x) {
      if (this.name === 'settings') {
        this.transaction.abort();
        throw new DOMException('full', 'QuotaExceededError');
      }
      return real.call(this, x);
    };
  });

it('an open trip can be saved under a name, and is found again under Your trips', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.trip('Central Ohio');
  await app.see('#keep', 'Save this trip');
  assert.equal(await app.$('#retitle').count(), 0);
  await app.$('#startat').selectOption('39097');
  const stops = await app.stops();
  await app.tap('#keep');
  assert.equal(
    await app.$('#ownname').inputValue(),
    `Central Ohio, ${month}`,
    'a name is filled in',
  );
  assert.equal(await focus(app), 'ownname');
  await app.see(
    '#ownhint',
    /^Saved trips go in your backups\. If one starts or ends at your location or a spot on the map/,
  );
  await app.page.keyboard.type('Spring loop');
  assert.equal(await app.$('#ownname').inputValue(), 'Spring loop', 'typing takes its place');
  await app.tap('#ownok');
  await app.see('#trip h2', 'Spring loop');
  await app.see('#tripsaid', 'Saved. You can find it under Your trips.');
  await app.see('#tripdone', '1 of 14 visited, none since you saved it');
  assert.equal(await app.$('#keep').count(), 0, 'it is saved');
  assert.deepEqual(await app.stops(), stops, 'the same drive');
  assert.equal(await focus(app), 'trip');
  await app.tap('#tripoff');
  await app.tap('#nearon');
  assert.deepEqual(await list(app), [
    'Spring loop 1 of 14 visited, none since you saved it Next stop: Madison County, London',
  ]);
  assert.equal(await app.$('#trips button').count(), 6, 'the pre-built ones are below');
  await app.see(
    '#tripsmall',
    /^Saved trips go in your backups\. If one starts or ends at your location or a spot on the map/,
  );
  await reopen(app, 'Spring loop');
  await app.see('#trip h2', 'Spring loop');
  assert.equal(await app.$('#startat').inputValue(), '39097', 'from the same stop');
  assert.deepEqual(await app.stops(), stops);
  assert.equal(await app.$('#stops circle').count(), 14);
  assert.equal(await app.$('#tripsaid').isVisible(), false, 'said once');
});
it('with nothing saved, the trips start with Plan a trip', async ({phone}) => {
  const app = await (await phone()).open();
  assert.deepEqual(await list(app), []);
  assert.equal(await app.$('#mytrips').count(), 0);
  assert.deepEqual(await app.$('#trip h3').allInnerTexts(), ['Plan a trip']);
  assert.doesNotMatch(await app.text('#trip'), /Your trips|backups/);
});
it('several trips can be saved, and changing one leaves the others alone', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#goback');
  await app.$('#trips button').filter({hasText: 'Central Ohio'}).tap();
  await app.see('#trip h2', 'Central Ohio');
  await save(app, 'Fall loop');
  await app.$('#startat').selectOption('39041');
  await until(
    async () => (await kept(app)).map(t => [t.name, t.from]).sort(),
    [
      ['Fall loop', '39041'],
      ['Spring loop', '39049'],
    ],
  );
  await app.close();
  app = await p.open();
  await app.see('#trip h2', 'Fall loop');
  await app.tap('#goback');
  assert.deepEqual(
    await app.$('#mytrips b').allInnerTexts(),
    ['Fall loop', 'Spring loop'],
    'the newest first',
  );
  await reopen(app, 'Spring loop');
  assert.equal(await app.$('#startat').inputValue(), '39049');
});
it('a saved trip is there after closing the app, with no signal', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.page.evaluate(() => navigator.serviceWorker.ready);
  await until(
    () => app.page.evaluate(() => !!navigator.serviceWorker.controller),
    true,
    'the offline copy is in use',
  );
  await app.trip('Southeast Ohio');
  await app.$('#startat').selectOption('39053');
  await save(app, 'Hill country');
  await app.tap('#tripoff');
  await until(async () => (await app.stored('settings')).find(s => s.id === 'trip')?.value, null);
  await app.close();
  loseSignal();
  app = await p.open();
  assert.equal(await app.$('#trip').count(), 0);
  assert.equal((await list(app)).length, 1);
  await reopen(app, 'Hill country');
  assert.match((await app.stops())[0], /^1 Gallia/);
  await app.tap('#goback');
  await app.$('#trips button').filter({hasText: 'Central Ohio'}).tap();
  await app.see('#trip h2', 'Central Ohio');
  await save(app, 'With no signal');
  assert.equal((await kept(app)).length, 2);
});
it('since you saved it goes by the date of each visit, and drops when one is removed', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.see('#tripdone', '0 of 14 visited');
  await app.mark('39049');
  await app.see('#tripdone', '1 of 14 visited, 1 since you saved it');
  await app.county('39097');
  await app.$('#date').fill('2019-07-04');
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  await app.tap('#x');
  await app.see('#tripdone', '2 of 14 visited, 1 since you saved it', 'an old visit is not since');
  await app.county('39049');
  await app.tap('#drop');
  await app.yes();
  await app.see('#tripdone', '1 of 14 visited, none since you saved it');
});
it('if the phone is full, the app says so and does not show the trip as saved', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await fill(app);
  await app.tap('#keep');
  await app.$('#ownname').fill('Spring loop');
  await app.tap('#ownok');
  await app.see('#ownhint', "That didn't save: the phone is out of storage.");
  assert.equal(await app.$('#ownname').inputValue(), 'Spring loop', 'the name is still there');
  await app.see('#trip h2', 'Central Ohio');
  assert.deepEqual(await kept(app), []);
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.put = self.realPut;
  });
  await app.tap('#ownok');
  await app.see('#trip h2', 'Spring loop', 'and it can be tried again');
});
it('the trip screens say what cannot wait, and leave out what can', async ({phone}) => {
  const app = await (await phone()).open();
  const visits = ['39001', '39003', '39005', '39007', '39009', '39011'].map(fips => ({
    fips,
    visitedOn: '2026-01-05',
  }));
  await app.give('#old', tempFile('visited.json', {visits}));
  await app.see('#told', /added/);
  await app.tap('#menuoff');
  await app.see('#note', /aren't backed up/);
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  assert.equal(await app.text('#note'), '');
  await fill(app);
  await app.$('#startat').selectOption('39141');
  await app.see('#note', "That didn't save: the phone is out of storage.");
  const [note, map] = [await app.$('#note').boundingBox(), await app.$('#map').boundingBox()];
  assert.ok(note.y + note.height <= map.y, 'above the map');
});
it('a saved trip stays as it is when a phone that is full cannot rename or remove it', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await fill(app);
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await app.tap('#retitle');
  await app.$('#ownname').fill('Fall loop');
  await app.tap('#ownok');
  await app.see('#ownhint', "That didn't save: the phone is out of storage.");
  assert.equal(await app.$('#ownname').inputValue(), 'Fall loop', 'the name is still there');
  await app.tap('#ownno');
  await app.tap('#untrip');
  await app.yes();
  await app.see('#tripsaid', "That didn't save: the phone is out of storage.");
  await app.see('#trip h2', 'Spring loop');
  assert.deepEqual(
    (await kept(app)).map(t => t.name),
    ['Spring loop'],
  );
});
it('removing a saved trip asks first, and leaves visits alone', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049', 'Clock tower');
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#untrip');
  await app.see('#ask h2', 'Remove Spring loop?');
  await app.see(
    '#ask',
    /1 of 14 visited, none since you saved it\s+Your visits won't change\. The trip can't be brought back\./,
  );
  await app.no();
  assert.equal((await kept(app)).length, 1);
  await app.see('#trip h2', 'Spring loop');
  await app.tap('#untrip');
  await app.yes();
  await app.see('#trip h2', 'Trips');
  await app.see('#tripsaid', 'Removed Spring loop. Your visits are unchanged.');
  assert.equal(await focus(app), 'trip');
  assert.equal(await app.$('#mytrips').count(), 0);
  assert.deepEqual(await kept(app), []);
  assert.equal((await app.visit('39049')).notes, 'Clock tower');
  await app.$('#trips button').first().tap();
  await app.see('#trip h2', 'All of Ohio');
  await app.tap('#goback');
  await app.see('#trip h2', 'Trips');
  assert.equal(await app.$('#tripsaid').isVisible(), false, 'said once');
});
it('a saved trip can be renamed, but not to a name that is taken', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#goback');
  await app.$('#trips button').filter({hasText: 'Northwest'}).tap();
  await save(app, 'Fall loop');
  await app.tap('#retitle');
  assert.equal(await app.$('#ownname').inputValue(), 'Fall loop');
  await app.$('#ownname').fill('  spring  LOOP ');
  await app.tap('#ownok');
  await app.see('#ownhint', 'You already have a trip called Spring loop.');
  await app.$('#ownname').fill(' ');
  await app.tap('#ownok');
  assert.equal(await app.$('#ownname').isVisible(), true, 'it needs a name');
  await app.tap('#ownno');
  await app.see('#trip h2', 'Fall loop');
  assert.equal(await focus(app), 'retitle', 'back where it was asked');
  await app.tap('#retitle');
  await app.$('#ownname').fill('Winter  loop');
  await app.tap('#ownok');
  await app.see('#trip h2', 'Winter loop');
  assert.deepEqual((await kept(app)).map(t => t.name).sort(), ['Spring loop', 'Winter loop']);
  await app.tap('#retitle');
  await app.tap('#ownok');
  await until(() => app.$('#ownname').count(), 0, 'its own name is not taken');
});
it('a saved trip can be renamed right in the list', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#goback');
  await app.$('#trips button').filter({hasText: 'Northwest'}).tap();
  await save(app, 'Fall loop');
  await app.tap('#goback');
  const rename = name => app.$(`#mytrips button[aria-label="Rename ${name}"]`);
  const named = () => app.$('#mytrips li > button b').allInnerTexts();
  assert.deepEqual(await named(), ['Fall loop', 'Spring loop']);
  await rename('Fall loop').tap();
  assert.equal(await app.$('#ownname').inputValue(), 'Fall loop');
  assert.equal(await app.$('#mytrips li').first().locator('#ownform').count(), 1, 'in its own row');
  await rename('Spring loop').tap();
  assert.equal(await app.$('#ownform').count(), 1, 'one at a time');
  assert.equal(await app.$('#ownname').inputValue(), 'Spring loop');
  await app.$('#ownname').fill('fall loop');
  await app.tap('#ownok');
  await app.see('#ownhint', 'You already have a trip called Fall loop.');
  await app.$('#ownname').fill('Summer loop');
  await app.tap('#ownok');
  await until(named, ['Fall loop', 'Summer loop']);
  const at = () => app.page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  assert.equal(await at(), 'Rename Summer loop', 'the keyboard is where it was');
  await rename('Fall loop').tap();
  await app.tap('#ownno');
  assert.equal(await at(), 'Rename Fall loop');
  assert.deepEqual((await kept(app)).map(t => t.name).sort(), ['Fall loop', 'Summer loop']);
  await app.see('#trip h2', 'Trips', 'and it never left the list');
});
it('a saved trip can be removed right in the list, after a question', async ({phone}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#goback');
  await app.$('#trips button').filter({hasText: 'Northwest'}).tap();
  await save(app, 'Fall loop');
  await app.tap('#goback');
  const remove = () => app.$('#mytrips button[aria-label="Remove Spring loop"]').tap();
  await remove();
  await app.see('#ask h2', 'Remove Spring loop?');
  await app.see('#ask', /1 of 14 visited, none since you saved it/);
  await app.no();
  assert.equal((await kept(app)).length, 2);
  await remove();
  await app.yes();
  await app.see('#tripsaid', 'Removed Spring loop. Your visits are unchanged.');
  assert.deepEqual(await app.$('#mytrips li > button b').allInnerTexts(), ['Fall loop']);
  assert.equal(await focus(app), 'trip');
  assert.deepEqual(
    (await kept(app)).map(t => t.name),
    ['Fall loop'],
  );
  await app.tap('#tripoff');
  await app.count(1);
});
it('your own trips come first, and the ones to plan are below', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#goback');
  assert.deepEqual(await app.$('#trip h3').allInnerTexts(), ['Your trips', 'Plan a trip']);
  const tops = [];
  for (const s of ['#mytrips', '#custom', '#trips']) tops.push((await app.$(s).boundingBox()).y);
  assert.deepEqual(
    tops,
    [...tops].sort((a, b) => a - b),
  );
  assert.ok(tops[0] < 200, `yours start at ${tops[0]}`);
});
it('Save, Rename and Remove are right under the map, without scrolling', async ({phone}) => {
  const app = await (await phone({viewport: {width: 402, height: 874}})).open();
  const inView = async (...all) => {
    await until(() => app.page.evaluate(() => scrollY), 0, 'the map is in view');
    const {y: next} = await app.$('#next').boundingBox();
    for (const s of all) {
      const {y, height} = await app.$(s).boundingBox();
      assert.ok(
        y + height <= Math.min(next, 874),
        `${s} ends at ${y + height}, and #next is at ${next}`,
      );
    }
  };
  await app.trip('Central Ohio');
  await inView('#keep');
  assert.equal(await app.$('#unsaved').count(), 0, 'a pre-built one is always there');
  await save(app, 'Spring loop');
  await inView('#retitle', '#untrip', '#tripsaid');
});
it('a name that is taken is not used twice when saving either, and the next one is offered', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  const central = () => app.$('#trips button').filter({hasText: 'Central Ohio'}).tap();
  await app.trip('Central Ohio');
  await app.tap('#keep');
  await app.tap('#ownok');
  await app.see('#trip h2', `Central Ohio, ${month}`);
  await app.tap('#goback');
  await central();
  await app.see('#trip h2', 'Central Ohio');
  await app.tap('#keep');
  assert.equal(await app.$('#ownname').inputValue(), `Central Ohio, ${month} (2)`);
  await app.$('#ownname').fill(`Central Ohio, ${month}`);
  await app.tap('#ownok');
  await app.see('#ownhint', `You already have a trip called Central Ohio, ${month}.`);
  await app.tap('#ownno');
  assert.equal(await focus(app), 'keep');
  assert.equal((await kept(app)).length, 1);
});
it('two taps on Save make one trip', async ({phone}) => {
  const app = await (await phone()).open();
  await app.trip('Central Ohio');
  await app.tap('#keep');
  await app.page.evaluate(() => {
    const b = document.querySelector('#ownok');
    b.click();
    b.click();
  });
  await app.see('#tripsaid', /^Saved\./);
  assert.equal((await kept(app)).length, 1);
});
it('a damaged saved trip is skipped, and the rest are there', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.page.evaluate(
    () =>
      new Promise(ok => {
        const r = indexedDB.open('courthouses');
        r.onsuccess = () => {
          const t = r.result.transaction('settings', 'readwrite');
          t.objectStore('settings').put({
            id: 't-00000000000b',
            value: {id: 't-00000000000b', name: 'Broken', stops: 'none'},
          });
          t.oncomplete = () => {
            r.result.close();
            ok();
          };
        };
      }),
  );
  await app.close();
  app = await p.open();
  await app.see('#trip h2', 'Spring loop');
  await app.tap('#goback');
  assert.deepEqual(await app.$('#mytrips b').allInnerTexts(), ['Spring loop']);
});
it('a backup brings saved trips to a new phone, with their names and starting stops', async ({
  phone,
}) => {
  const app = await (await phone()).open();
  await app.mark('39049');
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.$('#startat').selectOption('39097');
  await until(async () => (await kept(app)).map(t => t.from), ['39097']);
  const stops = await app.stops();
  const [had] = await kept(app);
  const file = await app.backup();
  await app.see('#kept', /Nothing has changed since\.$/);

  const next = await (await phone()).open();
  await next.give('#old', file);
  await next.tap('#ismine');
  await next.see('#told', '1 visit added. 1 saved trip added.');
  await next.tap('#menuoff');
  assert.deepEqual(await list(next), [
    'Spring loop 1 of 14 visited, none since you saved it Next stop: Madison County, London',
  ]);
  await reopen(next, 'Spring loop');
  await next.see('#trip h2', 'Spring loop');
  assert.equal(await next.$('#startat').inputValue(), '39097');
  assert.deepEqual(await next.stops(), stops);
  const [got] = await kept(next);
  assert.deepEqual({...got, updatedAt: ''}, {...had, updatedAt: ''});

  // the same file once more, after a change of its own
  await next.tap('#retitle');
  await next.$('#ownname').fill('Fall loop');
  await next.tap('#ownok');
  await next.see('#trip h2', 'Fall loop');
  await next.give('#old', file);
  await next.see('#told', '1 visit already here. 1 saved trip already here.');
  await next.tap('#menuoff');
  assert.match((await list(next))[0], /^Fall loop /);
  assert.equal((await kept(next)).length, 1);
});
it('with a saved trip and no visits yet, there is something to back up', async ({phone}) => {
  const p = await phone();
  let app = await p.open();
  await app.tap('#menuon');
  assert.equal(await app.$('#zip').isDisabled(), true, 'nothing yet');
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#menuon');
  await app.see('#kept', 'No backup yet.');
  assert.equal(await app.$('#csv').isDisabled(), true, 'a spreadsheet only has visits');
  const file = await app.backup();
  await app.see('#kept', /Nothing has changed since\.$/);
  await app.tap('#menuoff');
  await list(app);
  await reopen(app, 'Spring loop');
  await app.tap('#retitle');
  await app.$('#ownname').fill('Fall loop');
  await app.tap('#ownok');
  await app.see('#trip h2', 'Fall loop');
  await app.close();
  app = await p.open();
  await app.tap('#menuon');
  await app.see('#kept', /1 saved trip isn't in it yet\.$/);

  const next = await (await phone()).open();
  await next.give('#old', file);
  await next.tap('#ismine');
  await next.see('#told', '1 saved trip added.');
  await next.count(0);
});
it("a friend's file brings their visits, not their saved trips", async ({phone}) => {
  const theirs = await (await phone()).open();
  await theirs.mark('39049');
  await theirs.trip('Central Ohio');
  await save(theirs, 'Spring loop');
  const file = await theirs.backup();
  const app = await (await phone()).open();
  assert.equal(await app.merge(file, 'Sam'), "Merged Sam's file: 1 visit.");
  assert.deepEqual(await kept(app), []);
  await app.see('#friends', /It holds your notes, photos and saved trips, but not/);
  await app.tap('#menuoff');
  assert.deepEqual(await list(app), []);
});
it('visits and saved trips come back together, or not at all when the phone is full', async ({
  phone,
}) => {
  const first = await (await phone()).open();
  await first.mark('39049');
  await first.trip('Central Ohio');
  await save(first, 'Spring loop');
  const file = await first.backup();
  const app = await (await phone()).open();
  await fill(app);
  await app.give('#old', file);
  await app.tap('#ismine');
  await app.see('#told', /out of storage, so nothing was restored/);
  assert.deepEqual([await app.stored('visits'), await kept(app)], [[], []]);
  await app.count(0);
  await app.page.evaluate(() => {
    IDBObjectStore.prototype.put = self.realPut;
  });
  await app.give('#old', file);
  await app.tap('#ismine');
  await app.see('#told', '1 visit added. 1 saved trip added.');
});
it('the Menu says where saved trips are, and they open even if the pre-built ones did not load', async ({
  phone,
}) => {
  const p = await phone({serviceWorkers: 'block'});
  let app = await p.open();
  await app.tap('#menuon');
  await app.see('#trips-in', /^Trips\s+Your saved trips, and new ones: /);
  await app.trip('Central Ohio');
  await save(app, 'Spring loop');
  await app.tap('#tripoff');
  await app.close();
  site.edit = (name, bytes) => (name === 'trips.json' ? 'not a list' : bytes);
  app = await p.open();
  assert.equal((await list(app)).length, 1);
  assert.equal(await app.$('#trips button').count(), 0);
  await reopen(app, 'Spring loop');
  assert.equal((await app.stops()).length, 14);
});
it('it fits a small phone, in dark mode too, with a long name, and everything to tap is big enough', async ({
  phone,
}) => {
  for (const o of [
    {viewport: {width: 320, height: 568}},
    {viewport: {width: 390, height: 760}, colorScheme: 'dark'},
  ])
    for (const name of [
      'Wolfeschlegelsteinhausenbergerdorffwelcheva'.slice(0, 40),
      'Every courthouse in the middle of Ohio 2',
    ]) {
      const app = await (await phone(o)).open();
      await app.mark('39049');
      const fits = async what => {
        assert.equal(
          await app.page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          what,
        );
        assert.deepEqual(
          await app.page.evaluate(() =>
            [
              ...document.querySelectorAll(
                '#trip button, #trip select, #trip summary, #trip input, #trip a.go',
              ),
            ]
              .filter(b => b.checkVisibility() && b.getBoundingClientRect().height < 43.5)
              .map(b => b.id || b.textContent),
          ),
          [],
          what,
        );
        assert.deepEqual(
          await app.page.evaluate(() => {
            const edge = document.querySelector('#trip').getBoundingClientRect().right + 0.5;
            return [...document.querySelectorAll('#trip button, #trip input, #trip p')]
              .filter(
                b =>
                  b.getBoundingClientRect().right > edge ||
                  (b.scrollWidth > b.clientWidth + 1 && b.tagName !== 'INPUT'),
              )
              .map(b => b.id || b.textContent);
          }),
          [],
          `${what}: past the edge`,
        );
      };
      await app.trip('Central Ohio');
      await fits('open');
      await app.tap('#keep');
      await fits('naming it');
      await app.$('#ownname').fill(name);
      await app.tap('#ownok');
      await app.see('#trip h2', name);
      await fits('saved');
      await app.tap('#goback');
      await fits('the list');
      assert.equal(await app.$('#mytrips li > button').count(), 1);
    }
});
it('while visits cannot be read, a trip opens but is not saved, because nobody knows what has been visited', async ({
  phone,
}) => {
  const p = await phone();
  await p.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new Error('made up');
    };
  });
  const app = await p.open(false);
  await app.see('#note', /won't let the app save visits/);
  await app.trip('Central Ohio');
  assert.equal((await app.stops()).length, 14);
  assert.equal(await app.$('#keep').isDisabled(), true);
});
