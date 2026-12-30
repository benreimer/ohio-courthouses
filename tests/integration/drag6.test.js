// Throwaway: repeats the mouse drags and logs what the page hears.
import {it, engine, pause} from './phone.js';
const computer = {viewport: {width: 1280, height: 800}, isMobile: false, hasTouch: false, deviceScaleFactor: 1};
const view = app => app.page.evaluate(() => document.querySelector('#map > g').getAttribute('transform').match(/translate\((\S+) (\S+)\) scale\((\S+)\)/).slice(1).map(Number));
const middle = app => app.$('#map').evaluate(e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
for (let i = 1; i <= 22; i++) it(`drag ${i}`, {skip: engine !== 'webkit' && 'Safari only'}, async ({phone}) => {
  const p = await phone(computer, null); await p.addInitScript(() => { self.ev = []; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dragstart', 'dragend', 'selectstart', 'gotpointercapture', 'lostpointercapture', 'blur', 'focusin']) addEventListener(t, e => self.ev.push([t.replace('pointer', 'p.').replace('mouse', 'm.'), e.buttons, e.pointerId, Math.round(e.clientX), Math.round(e.clientY), e.target?.id || e.target?.tagName || 'win'].join(' ')), true); });
  const app = await p.open(), {mouse} = app.page, seen = [], drag = async (dx, dy) => { const [x, y] = await middle(app), n = await app.page.evaluate(() => { self.ev.push('---'); return self.ev.length; }); await mouse.move(x, y); await mouse.down(); for (let i = 1; i <= 4; i++) await mouse.move(x + dx * i / 4, y + dy * i / 4); await mouse.up(); await pause(60); const v = await view(app); seen.push({v: v.map(Math.round), n, at: [x, y].map(Math.round)}); };
  for (let i = 0; i < 2; i++) await app.$('#zin').click(); for (let i = 0; i < 4; i++) await drag(300, 300); for (let i = 0; i < 8; i++) await drag(-300, -300); const last = seen.at(-1).v;
  if (last[0] > -2239) { const ev = await app.page.evaluate(() => self.ev), from = seen[4].n; throw new Error(('DRAG views ' + seen.map(s => s.v.slice(0, 2).join(',') + '@' + s.at).join(' / ') + ' EVENTS ' + ev.slice(from - 1, from + 46).join('; ')).replace(/'/g, '')); }
});
