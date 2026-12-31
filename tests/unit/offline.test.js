// The heading font with no signal. The whole-app tests load nothing from the internet, so this runs
// sw.js by itself, with a pretend phone around it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code = fs.readFileSync(new URL('../../app/sw.js', import.meta.url), 'utf8');
const VERSION = code.match(/VERSION = '([^']+)'/)[1];
const FONT = 'https://fonts.gstatic.com/s/zillaslab/v1/600.woff2';

function phone(copies = {}) {
  const kept = new Map(Object.entries(copies).map(([k, v]) => [k, new Map(Object.entries(v))]));
  const asked = [];
  const web = {answer: () => new Response('the font')};
  const heard = {};
  const open = async name => {
    if (!kept.has(name)) kept.set(name, new Map());
    const copy = kept.get(name);
    return {
      match: async q => copy.get(q.url)?.clone(),
      put: async (q, r) => void copy.set(q.url, r),
    };
  };
  vm.runInNewContext(code, {
    URL,
    location: new URL('https://example.org/ohio-courthouses/sw.js'),
    self: {
      addEventListener: (what, hear) => (heard[what] = hear),
      clients: {claim: async () => {}},
    },
    caches: {open, keys: async () => [...kept.keys()], delete: async k => kept.delete(k)},
    fetch: async q => {
      asked.push(q.url);
      return web.answer();
    },
  });
  return {
    kept,
    asked,
    web,
    async get(url) {
      let reply;
      heard.fetch({request: {url, method: 'GET', mode: 'cors'}, respondWith: r => (reply = r)});
      return (await reply).text();
    },
    async update() {
      let done;
      heard.activate({waitUntil: d => (done = d)});
      await done;
    },
  };
}
const noSignal = () => {
  throw new TypeError('no signal');
};

test('the heading font is kept the first time, and is there with no signal', async () => {
  const p = phone();
  assert.equal(await p.get(FONT), 'the font');
  p.web.answer = noSignal;
  assert.equal(await p.get(FONT), 'the font');
  assert.deepEqual(p.asked, [FONT], 'it is loaded once');
});
test('an error in place of the font is not kept', async () => {
  const p = phone();
  p.web.answer = () => new Response('sorry', {status: 503});
  assert.equal(await p.get(FONT), 'sorry');
  p.web.answer = () => new Response('the font');
  assert.equal(await p.get(FONT), 'the font');
});
test('an update clears the old copy of the app, and keeps the fonts and its own', async () => {
  const p = phone({'1.0.0': {}, fonts: {[FONT]: new Response('the font')}, [VERSION]: {}});
  p.web.answer = noSignal;
  await p.update();
  assert.deepEqual([...p.kept.keys()], ['fonts', VERSION]);
  assert.equal(await p.get(FONT), 'the font');
});
