// Looking for a newer version. The browser is a stand-in that says what the test wants.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = () => import('../../app/updates/updates.ts');
const words = () => import('../../app/updates/updateView.ts');
const wait = (ms = 0) => new Promise(ok => setTimeout(ok, ms));
class Worker extends EventTarget {
  state = 'installing';
  become(state) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}
function browser({first = false} = {}) {
  // first: the app has never been opened here before
  const workers = new EventTarget();
  const reg = {
    installing: null,
    waiting: null,
    asked: 0,
    publish: null,
    signal: true,
    async update() {
      reg.asked++;
      await wait();
      if (!reg.signal) throw new TypeError('no signal');
      if (reg.publish) {
        reg.installing = reg.publish;
        reg.publish = null;
      }
    },
  };
  Object.assign(workers, {
    controller: first ? null : {},
    async register(file) {
      reg.file = file;
      return reg;
    },
  });
  const takeOver = w => {
    reg.installing = null;
    workers.controller = w;
    w.become('activating');
    workers.dispatchEvent(new Event('controllerchange'));
    w.become('activated');
  };
  return {workers, reg, takeOver};
}
async function app(o, clock, patience) {
  const {makeUpdates} = await load();
  const b = browser(o);
  const u = makeUpdates(b.workers, clock, patience);
  let ready = 0;
  u.listen(() => {
    ready++;
  });
  return {...b, ...u, ready: () => ready};
}

test('nothing newer', async () => {
  const a = await app();
  assert.equal(await a.check(), 'latest');
  assert.deepEqual([a.reg.file, a.reg.asked, a.ready()], ['sw.js', 1, 0]);
});
test('no signal, or a browser that cannot do this', async () => {
  const a = await app();
  a.reg.signal = false;
  assert.equal(await a.check(), 'failed');
  a.reg.signal = true;
  assert.equal(await a.check(), 'latest', 'and it can be tried again');
  const none = (await load()).makeUpdates(undefined);
  none.listen(() => assert.fail());
  assert.equal(await none.check(), 'failed');
  none.back();
});
test('a new version is fetched, takes over, and is told once', async () => {
  const a = await app();
  const w = (a.reg.publish = new Worker());
  const job = a.check();
  await wait(5);
  w.become('installed');
  a.takeOver(w);
  assert.equal(await job, 'ready');
  assert.equal(a.ready(), 1);
  assert.equal(await a.check(), 'ready', 'still true');
  assert.equal(a.reg.asked, 1, 'without asking again');
});
test('a version that is not all there yet is on its way', async () => {
  const a = await app();
  const w = (a.reg.publish = new Worker());
  const job = a.check();
  await wait(5);
  a.reg.installing = null;
  w.become('redundant');
  assert.equal(await job, 'coming');
  assert.equal(a.ready(), 0);
});
test('a slow phone gets an answer, and is told when the new version is there', async () => {
  const a = await app({}, Date.now, 30);
  const w = (a.reg.publish = new Worker());
  assert.equal(await a.check(), 'coming');
  assert.equal(a.ready(), 0);
  a.takeOver(w);
  assert.equal(a.ready(), 1);
  assert.equal(await a.check(), 'ready');
  const b = await app({}, Date.now, 30);
  b.reg.update = () => new Promise(() => {});
  assert.equal(await b.check(), 'failed', 'no answer at all');
});
test('asking twice looks once', async () => {
  const a = await app();
  const both = await Promise.all([a.check(), a.check()]);
  assert.deepEqual([both, a.reg.asked], [['latest', 'latest'], 1]);
  await a.check();
  assert.equal(a.reg.asked, 2);
});
test('the first time the app is opened, the version that takes over is not a newer one. The next is', async () => {
  const a = await app({first: true});
  const take = () => a.takeOver(new Worker());
  take();
  assert.equal(a.ready(), 0);
  assert.equal(await a.check(), 'latest');
  take();
  assert.equal(a.ready(), 1);
});
test('a version that takes over before anything was asked is told too', async () => {
  const a = await app();
  a.takeOver(new Worker());
  assert.equal(a.ready(), 1);
});
test('coming back looks again after an hour, and not before', async () => {
  let now = 1e12;
  const a = await app({}, () => now);
  const back = async minutes => {
    now += minutes * 60000;
    a.back();
    await wait(5);
    return a.reg.asked;
  };
  await a.check();
  assert.equal(await back(1), 1);
  assert.equal(await back(58), 1);
  assert.equal(await back(2), 2);
  assert.equal(await back(30), 2);
  a.reg.signal = false;
  assert.equal(await back(31), 3);
  a.reg.signal = true;
  assert.equal(await back(1), 4, 'no signal does not count as having looked');
  assert.equal(await back(1), 4);
});
test('what people are told', async () => {
  const {checkedText, UPDATE_READY} = await words();
  const say = (found, update = false) => checkedText(found, update, '1.2.0');
  assert.equal(UPDATE_READY, 'A new version is ready.');
  assert.deepEqual(
    [null, 'looking', 'latest', 'coming', 'failed', 'ready'].map(f => say(f)),
    [
      '',
      'Checking…',
      'You have the latest version, 1.2.0.',
      'A new version is on its way. Try again in a few minutes.',
      "Couldn't check. Make sure you have a signal, then try again.",
      UPDATE_READY,
    ],
  );
  for (const f of [null, 'looking', 'latest', 'coming', 'failed'])
    assert.equal(say(f, true), UPDATE_READY, 'it arrived in the meantime');
});
