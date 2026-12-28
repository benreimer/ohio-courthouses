import assert from 'node:assert/strict';
import {it, until, statehouse} from './phone.js';
const here = {permissions: ['geolocation'], geolocation: statehouse};

it('one tap shows what is near, closest first', async ({phone}) => {
  const app = await (await phone(here)).open(); await app.mark('39041'); await app.tap('#nearon'); await app.see('#found', '17 courthouses within 50 miles of where you are, 16 not visited.');
  const r = await app.rows(); assert.deepEqual(r.slice(0, 2), ['Franklin Under 1 mi', 'Delaware 24 mi']); assert.equal(r.length, 17); await app.see('#hint', /^Near Columbus, found today at /);
  await app.county('39041'); await app.see('#fact', /24 miles from where you are\.$/); await app.tap('#x'); await app.tap('#nearoff'); assert.equal((await app.rows()).length, 88);
});
it('the distance can be typed or slid', async ({phone}) => {
  const app = await (await phone(here)).open(); await app.tap('#nearon'); await app.see('#found', /^17/);
  await app.$('#miles').fill('30'); await app.$('#miles').blur(); await app.see('#found', /^6 courthouses within 30 miles/); assert.equal((await app.rows()).length, 6);
  await app.$('#slide').evaluate(e => { e.value = 100; e.dispatchEvent(new Event('input')); }); assert.equal(await app.$('#miles').inputValue(), '100');
  await app.$('#miles').fill('999'); await app.$('#miles').blur(); assert.equal(await app.$('#miles').inputValue(), '300'); assert.equal((await app.rows()).length, 88); await app.$('#miles').fill(''); await app.$('#miles').blur(); assert.equal(await app.$('#miles').inputValue(), '300');
});
it('it is still on after closing the app, and follows you when you come back', async ({phone}) => {
  const p = await phone(here); let app = await p.open(); await app.tap('#nearon'); await app.see('#found', /^17/); await app.$('#miles').fill('30'); await app.$('#miles').blur(); await until(async () => (await app.stored('settings')).find(s => s.id === 'near')?.value.miles, 30);
  await app.close(); app = await p.open(); await app.see('#found', /within 30 miles of where you are/); assert.equal((await app.rows())[0], 'Franklin Under 1 mi');
  await p.setGeolocation({latitude: 40.30, longitude: -83.07}); await app.page.evaluate(() => { const d = Date.now; Date.now = () => d() + 120000; document.dispatchEvent(new Event('visibilitychange')); }); await until(async () => (await app.rows())[0], 'Delaware Under 1 mi');
});
it('a town works as the starting point', async ({phone}) => {
  const app = await (await phone(here)).open(); await app.tap('#nearon'); await app.see('#found', /^17/); await app.$('#town').fill('findlay oh'); await app.tap('#hits li >> nth=0'); await app.see('#found', /within 50 miles of Findlay/); assert.equal((await app.rows())[0], 'Hancock Under 1 mi'); await app.see('#me', 'Use my location');
  await app.$('#town').fill('zzzz'); await app.see('#hits', /^No town by that name/); await app.$('#town').press('Escape'); await app.see('#found', /of Findlay/); await app.$('#town').fill('lima'); await app.$('#town').press('Enter'); await app.see('#found', /of Lima/);
});
it('a tap on the map works as the starting point', async ({phone}) => {
  const app = await (await phone(here)).open(); await app.tap('#nearon'); await app.see('#found', /^17/); await app.tap('#spot'); await app.see('#note', /^Tap the map where you are\./); await app.tap('#nopick'); await app.see('#found', /where you are/); await app.tap('#spot'); await until(() => app.page.evaluate(() => scrollY), 0);
  const [x, y] = await app.page.evaluate(() => { const d = document.querySelectorAll('.dot')[20]; d.style.display = ''; const b = d.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await app.page.touchscreen.tap(x, y); await app.see('#found', /your spot near Delaware/); assert.equal(await app.$('#card').isVisible(), false);
});
it('far from Ohio, the old starting point stays', async ({phone}) => {
  const p = await phone(here), app = await p.open(); await app.tap('#nearon'); await app.see('#found', /^17/); await p.setGeolocation({latitude: 28.5, longitude: -81.4}); await app.tap('#me'); await app.see('#hint', /long way from Ohio/); await app.see('#found', /^17/);
});
it('without permission, the other ways still work', async ({phone}) => {
  const app = await (await phone({}, () => { Object.defineProperty(navigator, 'standalone', {value: true}); navigator.geolocation.getCurrentPosition = (a, b) => setTimeout(() => b({code: 1}), 50); })).open(); await app.tap('#nearon'); await app.see('#hint', /didn't allow it/); assert.equal(await app.$('#me').isEnabled(), true); await app.$('#town').fill('toledo'); await app.tap('#hits li >> nth=0'); await app.see('#found', /of Toledo/);
});
it('says what is left, or what is closest', async ({phone}) => {
  const app = await (await phone(here)).open(); await app.tap('#nearon'); await app.see('#found', /^17/); await app.$('#miles').fill('1'); await app.$('#miles').blur(); await app.see('#found', '1 courthouse within 1 mile of where you are, none visited yet.');
  await app.mark('39049'); await app.see('#found', '1 courthouse within 1 mile of where you are, already visited.'); await app.tap('#t-todo'); await app.see('#none', /^Nothing left to visit in this range\. The closest one left is Delaware County, 24 miles away\.$/);
});
