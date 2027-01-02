// The whole app with one more list in it, which took an entry and a file of places. Every screen
// has it, and a place that is on two lists is one place.
import assert from 'node:assert/strict';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {after, before} from 'node:test';
import {it, site, until} from './phone.js';
import {BRIDGES, withThirdList} from '../third-list.mjs';
let copy;
before(() => {
  copy = withThirdList();
  execFileSync('node', ['build.mjs'], {cwd: copy.dir});
});
after(() => copy.drop());
const withIt = async (phone, o, list) => {
  const p = await phone(o);
  site.from = path.join(copy.dir, 'dist');
  return p.open(true, list);
};
const {both, town, border} = BRIDGES;

it('a new list has a card on the start screen, marks, rows, a search and a count', async ({
  phone,
}) => {
  const app = await withIt(phone, {}, null);
  await app.see('#go-bridge', /^Bridges\s+0 of 3\s+3 to go$/);
  await app.tap('#go-bridge');
  await app.see('h1', 'Bridges');
  await app.see('#note', "Tap a bridge once you've crossed it.");
  assert.equal(await app.$('#map .mark polygon').count(), 3, 'in a shape of their own');
  await app.$('#q').fill('border');
  await until(() => app.$('#rows li').count(), 1);
  await app.county(border.id);
  await app.see('#who', 'Border Bridge');
  await app.see('#where', '1 Main St, Yellow Springs');
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  await app.tap('#x');
  await app.count(1);
  await app.tap('#count button');
  await app.see('#tiles', /^Visited\s+1 of 3/);
});
it('a place on two lists is one place, with one visit', async ({phone}) => {
  const app = await withIt(phone, {}, 'bridge');
  await app.county(both.id);
  await app.see('#who', 'Taft National Historic Site');
  await app.tap('#mark');
  await app.see('#say', 'Saved.');
  await app.tap('#x');
  await app.count(1);
  await app.tap('#lists');
  await app.see('#go-presidential', /1 of 1\d/);
  await app.see('#go-courthouse', /0 of 88/);
  await app.choose('presidential');
  assert.equal(await app.$(`[data-p="${both.id}"] .mark circle`).count(), 1);
});
it('the start screen has room for it, also on a small phone', async ({phone}) => {
  for (const o of [{viewport: {width: 320, height: 568}}, {viewport: {width: 844, height: 390}}]) {
    const app = await withIt(phone, o, null);
    await app.look('with three lists');
    await app.tap('#go-bridge');
    await app.county(town.id);
    await app.look('with a card');
    await app.close();
  }
});
