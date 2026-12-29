import assert from 'node:assert/strict';
import {it, pause, site, statehouse} from './phone.js';
const here = {permissions: ['geolocation'], geolocation: statehouse};
const sample = (go, ms = 900) => new Promise(async ok => { const out = [], t0 = performance.now(); let scrolls = 0, frames = 0, muts = 0; const c = () => scrolls++; addEventListener('scroll', c); const m = new MutationObserver(r => { muts += r.length; }); m.observe(document.body, {subtree: true, childList: true, attributes: true, characterData: true}); let on = true; const f = () => { frames++; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f); eval(go); out.push(Math.round(scrollY)); while (performance.now() - t0 < ms) { await new Promise(r => setTimeout(r, 60)); out.push(Math.round(scrollY)); } on = false; removeEventListener('scroll', c); m.disconnect(); ok(`${out.join(',')} events ${scrolls} frames ${frames} changes ${muts} height ${document.documentElement.scrollHeight}`); });
const TRIES = {
  tap: "document.querySelector('#spot').click()",
  plain: "scrollTo({top: 0, behavior: 'smooth'})",
  jump: "scrollTo({top: 0})",
};
for (const old of [true, false]) for (const [name, go] of Object.entries(TRIES)) it(`${old ? 'old' : 'new'} ${name}`, async ({phone}) => {
  site.old = old; const app = await (await phone(here)).open(); await app.tap('#nearon'); await app.see('#found', /^17/); await pause(500); const tag = await app.page.evaluate(() => document.querySelector('meta[name=app-version]').content); await app.page.evaluate(() => scrollTo(0, 500)); await pause(200);
  const a = await app.page.evaluate(`(${sample})(${JSON.stringify(go)})`); let b = ''; if (name === 'tap') b = ' THEN ' + await app.page.evaluate(`(${sample})(${JSON.stringify(TRIES.plain)})`); site.old = false; assert.fail(`${tag} ${a}${b}`);
});
for (const old of [true, false]) it(`${old ? 'old' : 'new'} drag`, async ({phone}) => {
  site.old = old; const app = await (await phone({viewport: {width: 1280, height: 800}, isMobile: false, hasTouch: false, deviceScaleFactor: 1}, null)).open(), {mouse} = app.page, view = () => app.page.evaluate(() => document.querySelector('#map > g').getAttribute('transform').replace(/\.\d+/g, '')); await app.$('#zin').click(); await app.$('#zin').click(); const out = [];
  const [x, y] = await app.$('#map').evaluate(e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); for (let n = 0; n < 5; n++) { const t = Date.now(); await mouse.move(x, y); await mouse.down(); for (let i = 1; i <= 4; i++) await mouse.move(x - 75 * i, y - 75 * i); await mouse.up(); await pause(60); out.push(await view() + ' ' + (Date.now() - t) + 'ms'); } await pause(1000); out.push('later ' + await view()); site.old = false; assert.fail(out.join(' | '));
});
