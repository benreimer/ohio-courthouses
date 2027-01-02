// The offer to check in at a courthouse: the switch in Settings, when the app looks for the phone
// by itself, and the line with Mark visited.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readBackup} from '../../app/backup/backup.ts';
import {ANDROID, day, it, pause, tempFile, until} from './phone.js';
// Franklin County's courthouse, from courthouses.json, and a walk away from it
const franklin = {latitude: 39.95504, longitude: -82.99933, accuracy: 20};
const north = miles => ({...franklin, latitude: franklin.latitude + miles / 69.09});
const at = geolocation => ({permissions: ['geolocation'], geolocation});
const OFFER = "You're at the Franklin County Courthouse. Mark visited";
const offered = app => app.$('#checkin').count();
const setting = async (app, id) => (await app.stored('settings')).find(s => s.id === id)?.value;
// what happens when someone leaves the app and comes back that many minutes later
const back = (app, minutes = 2) =>
  app.page.evaluate(minutes => {
    self.later = (self.later ?? 0) + minutes * 60000;
    self.clock ??= Date.now;
    Date.now = () => self.clock.call(Date) + self.later;
    document.dispatchEvent(new Event('visibilitychange'));
  }, minutes);
async function turnOn(app) {
  await app.tap('#offer');
  await until(() => app.$('#offer').isChecked(), true);
  await until(() => setting(app, 'checkIn'), true);
}
// A phone that counts how often it is asked, and answers when the test says so. It starts over each
// time the app is opened, as an iPhone does with what it was allowed
/* global answer, refuse */
const slow = () => {
  Object.defineProperty(navigator, 'standalone', {value: true});
  self.asked = 0;
  self.leave = 'prompt';
  navigator.permissions.query = async () => ({state: self.leave});
  const waiting = [];
  navigator.geolocation.getCurrentPosition = (ok, no) => {
    self.asked++;
    waiting.push([ok, no]);
  };
  self.answer = (latitude, longitude, accuracy = 20) => {
    self.leave = 'granted';
    waiting.shift()[0]({coords: {latitude, longitude, accuracy}});
  };
  self.refuse = code => waiting.shift()[1]({code});
};
const asked = app => app.page.evaluate(() => self.asked);

it('it is off at first, and then the app never looks for the phone by itself', async ({phone}) => {
  const p = await phone({}, slow);
  const app = await p.open();
  await app.tap('#menuon');
  assert.equal(await app.$('#offer').isChecked(), false);
  const gap = await app.page.evaluate(() => {
    const box = document.querySelector('#offer');
    const words = document.createRange();
    words.selectNodeContents(box.nextSibling);
    return words.getBoundingClientRect().left - box.getBoundingClientRect().right;
  });
  assert.ok(gap >= 6 && gap <= 16, `the words are right beside the box, and not ${gap} away`);
  await back(app);
  await pause(150);
  assert.equal(await asked(app), 0);
  assert.equal(await offered(app), 0);
});
it('at a courthouse, one tap marks the visit with the date of today and opens its card', async ({
  phone,
}) => {
  const p = await phone(at(franklin));
  let app = await p.open();
  await turnOn(app);
  await app.tap('#menuoff');
  await app.see('#note', OFFER);
  await app.count(0);
  await app.tap('#checkin');
  await app.see('#who', 'Franklin County Courthouse');
  await app.see('#say', 'Saved.');
  await app.count(1);
  const saved = await until(
    () => app.visit('39049'),
    v => !!v,
  );
  assert.deepEqual([saved.visitedOn, saved.notes, saved.photoIds], [day, '', []]);
  await app.$('#notes').fill('Sunny');
  await app.$('#notes').blur();
  await until(async () => (await app.visit('39049')).notes, 'Sunny');
  await app.tap('#x');
  await app.see('#note', '87 to go.', 'nothing is offered once you have been');
  // opened again, it looks by itself, and there is nothing to offer
  await app.close();
  app = await p.open();
  await until(() => app.$('#offer').isChecked(), true, 'still on');
  await pause(200);
  assert.equal(await offered(app), 0);
});
it('opened fresh at a courthouse, the offer is there without a tap', async ({phone}) => {
  const p = await phone(at(north(5)));
  let app = await p.open();
  await turnOn(app);
  await app.tap('#menuoff');
  await app.see('#note', /^Tap a county/);
  await app.close();
  await p.setGeolocation(franklin);
  app = await p.open();
  await app.see('#note', OFFER);
  const near = await setting(app, 'near');
  assert.equal(near?.lat, undefined, 'where the phone was is not kept');
  assert.doesNotMatch(
    JSON.stringify(await app.stored('settings')),
    /39\.95|82\.99/,
    'nor anywhere else',
  );
});
it('a quarter of a mile is close enough, and no further, and a rough location is not', async ({
  phone,
}) => {
  const p = await phone(at(north(0.23)));
  const app = await p.open();
  await turnOn(app);
  await app.tap('#menuoff');
  await app.see('#note', OFFER);
  await p.setGeolocation(north(0.28));
  await back(app);
  await until(() => offered(app), 0, 'somewhere else');
  await p.setGeolocation(franklin);
  await back(app);
  await app.see('#note', OFFER);
  await p.setGeolocation({...franklin, accuracy: 3000});
  await back(app);
  await until(() => offered(app), 0, 'only roughly known');
});
it('the offer goes away by itself after a quarter of an hour', async ({phone}) => {
  const p = await phone({}, slow);
  const app = await p.open();
  await app.page.clock.install();
  await app.tap('#offer');
  await app.page.evaluate(() => answer(39.95504, -82.99933));
  await app.tap('#menuoff');
  await app.see('#note', OFFER);
  await app.page.clock.fastForward('14:00');
  assert.equal(await offered(app), 1);
  await app.page.clock.fastForward('02:00');
  await until(() => offered(app), 0);
});
it('coming back looks again, but not within a minute, and not after a no', async ({phone}) => {
  const p = await phone({}, slow);
  const app = await p.open();
  await app.tap('#offer');
  await app.see('#offersaid', 'Finding you…');
  await app.page.evaluate(() => answer(41, -82));
  await until(() => app.$('#offersaid').innerText(), '');
  await back(app, 0.5);
  await pause(150);
  assert.equal(await asked(app), 1);
  await back(app, 1);
  await until(() => asked(app), 2);
  await app.page.evaluate(() => refuse(1));
  await pause(50);
  await back(app, 5);
  await pause(150);
  assert.equal(await asked(app), 2, 'it said no');
  assert.equal(await setting(app, 'checkIn'), true, 'and the switch is as it was left');
});
it('if the phone does not allow it, the switch goes back off and says why', async ({phone}) => {
  const p = await phone({}, slow);
  const app = await p.open();
  await app.tap('#offer');
  assert.equal(await app.$('#offer').isChecked(), true, 'on while it asks');
  await app.page.evaluate(() => refuse(1));
  await app.see('#offersaid', /^The phone didn't allow it\./);
  assert.equal(await app.$('#offer').isChecked(), false);
  await until(() => setting(app, 'checkIn'), false);
  // allowed this time, but it can't tell where it is. That can be better at the next courthouse
  await app.tap('#offer');
  await app.page.evaluate(() => refuse(2));
  await app.see('#offersaid', /^The phone couldn't find you this time\./);
  assert.equal(await app.$('#offer').isChecked(), true);
  await app.tap('#offer');
  await until(() => app.$('#offersaid').innerText(), '', 'nothing to say once it is off');
  assert.equal(await app.$('#offer').isChecked(), false);
});
it('turned off while the phone is still looking, nothing is offered', async ({phone}) => {
  const app = await (await phone({}, slow)).open();
  await app.tap('#offer');
  await app.tap('#offer');
  await app.page.evaluate(() => refuse(1));
  await pause(150);
  assert.equal(await app.text('#offersaid'), '', 'nor is there a problem to tell');
  await app.tap('#offer');
  await app.tap('#offer');
  await app.page.evaluate(() => answer(39.95504, -82.99933));
  await app.tap('#menuoff');
  await pause(150);
  assert.equal(await offered(app), 0);
  await app.tap('#nearon');
  await app.page.evaluate(() => answer(39.95504, -82.99933));
  await app.see('#townhint', /^Near Columbus/);
  assert.equal(await offered(app), 0, 'near me offers nothing either');
});
it('a tap on near me or the closest stop offers it too', async ({phone}) => {
  const p = await phone({}, slow);
  const app = await p.open();
  await app.tap('#offer');
  await app.page.evaluate(() => answer(41, -82));
  await app.tap('#menuoff');
  await app.tap('#nearon');
  await app.page.evaluate(() => answer(39.95504, -82.99933));
  await app.see('#note', OFFER);
  await app.tap('#me');
  await app.page.evaluate(() => answer(39.9, -82.9));
  await until(() => offered(app), 0);
  await app.trip('Central Ohio');
  await app.tap('#closest');
  await app.page.evaluate(() => answer(39.95504, -82.99933));
  await app.see('#trip #note', OFFER);
});
it('on a trip, the offer is at the top, and marking it ticks off the stop', async ({phone}) => {
  const p = await phone(at(north(5)));
  let app = await p.open();
  await turnOn(app);
  await app.trip('Central Ohio');
  await app.see('#trip #note', '');
  await p.setGeolocation(franklin);
  await app.close();
  app = await p.open();
  await app.see('#trip #note', OFFER);
  await app.tap('#checkin');
  await app.see('#who', 'Franklin County Courthouse');
  await app.tap('#x');
  await app.see('#tripdone', /^1 of 14 visited/);
  await app.see('#trip #note', '');
});
it('a visit by a friend is not yours, so it is still offered', async ({phone}) => {
  const p = await phone(at(franklin));
  const app = await p.open();
  const sam = tempFile('sam.json', {visits: [{fips: '39049', visitedOn: '2026-01-05'}]});
  await app.merge(sam, 'Sam');
  await turnOn(app);
  await app.tap('#menuoff');
  await app.tap('#g-all');
  await app.count(1);
  await app.see('#note', OFFER);
});
it('a full phone says that the visit was not saved, and it is offered again', async ({phone}) => {
  const p = await phone(at(franklin));
  const app = await p.open();
  await turnOn(app);
  await app.tap('#menuoff');
  await app.see('#note', OFFER);
  await app.page.evaluate(() => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (x) {
      if (this.name === 'visits') throw new DOMException('full', 'QuotaExceededError');
      return real.call(this, x);
    };
    self.room = () => (IDBObjectStore.prototype.put = real);
  });
  await app.tap('#checkin');
  await app.see('#say', /^That didn't save/);
  await app.count(0);
  await app.page.evaluate(() => void self.room());
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  await app.count(1);
});
it('a backup is the same with the switch on, and another phone keeps its own', async ({phone}) => {
  const p = await phone(at(franklin));
  const app = await p.open();
  await app.mark('39041');
  const read = async f => {
    const {data} = await readBackup(new Uint8Array(fs.readFileSync(f)).buffer);
    return {...data, madeAt: ''};
  };
  const before = await read(await app.backup());
  await turnOn(app);
  const f = await app.backup();
  assert.deepEqual(await read(f), before);
  const other = await (await phone()).open();
  await other.give('#old', f);
  await other.tap('#ismine');
  await other.see('#told', /^1 visit added/);
  assert.equal(await other.$('#offer').isChecked(), false);
});

/* ---------- near me, opened fresh ---------- */
it('on an iPhone, near me finds you again when the app is opened fresh within a day', async ({
  phone,
}) => {
  const p = await phone({}, slow);
  let app = await p.open();
  await app.tap('#nearon');
  await app.page.evaluate(() => answer(39.9612, -82.9988));
  await app.see('#found', /^17/);
  await until(async () => (await setting(app, 'near'))?.lat, 39.9612);
  const reopen = async () => {
    await app.close();
    app = await p.open();
    await app.see('#townhint', /^Near /);
  };
  // right away it is still the same place
  await reopen();
  await pause(150);
  assert.equal(await asked(app), 0);
  // two minutes later it may have moved
  await back(app, 2);
  await app.see('#me', 'Finding you…');
  await app.page.evaluate(() => answer(41.04, -83.65));
  await app.see('#townhint', /^Near Findlay, found/);
  // and after more than a day the phone would ask, so it waits for a tap
  await reopen();
  await back(app, 25 * 60);
  await pause(150);
  assert.equal(await asked(app), 0);
  assert.equal(await app.text('#me'), 'Update my location');
});
it('on other phones, near me still waits if the phone would ask', async ({phone}) => {
  const p = await phone({userAgent: ANDROID}, slow);
  const app = await p.open();
  await app.tap('#nearon');
  await app.page.evaluate(() => answer(39.9612, -82.9988));
  await app.see('#found', /^17/);
  await app.page.evaluate(() => (self.leave = 'prompt'));
  await back(app, 5);
  await pause(150);
  assert.equal(await asked(app), 1);
});
it('with both on, the phone is asked one question and not two', async ({phone}) => {
  const p = await phone({}, slow);
  const app = await p.open();
  await app.tap('#offer');
  await app.page.evaluate(() => answer(41, -82));
  await app.tap('#menuoff');
  await app.tap('#nearon');
  await app.page.evaluate(() => answer(41, -82));
  await app.see('#me', 'Update my location');
  const before = await asked(app);
  await app.page.evaluate(() => (self.leave = 'prompt'));
  await back(app, 5);
  await app.see('#me', 'Finding you…');
  await pause(150);
  assert.equal(await asked(app), before + 1);
  await app.page.evaluate(() => answer(39.95504, -82.99933));
  await app.see('#note', OFFER);
  await app.see('#townhint', /^Near Columbus/);
});
