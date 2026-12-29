// The screen: the header, the map and near me. The list, the menu and the card are in React, and the rest will follow one part at a time.
// What more than one screen needs is in state.ts. This file reads it, and changes it only through the actions there.
import {showScreens, openMenu, drawNow} from './screens.tsx';
import {shared} from './state.ts';
import {note} from './note.ts';
import {nearing, placesOf, together, totals} from './places.ts';
import {settled, clearPhoneCheck} from './store.js';
import {notKept, nearest} from './logic.js';   // the rules, tested in tests/unit
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const still = matchMedia('(prefers-reduced-motion:reduce)');
const shapes = new Map(), labels = new Map();
const data = shared.get;   // the shared data as it is now

document.addEventListener('visibilitychange', () => { if (document.hidden) note.finish(); });
addEventListener('pagehide', () => { note.finish(); });

/* ---------- drawing ---------- */
const W = 1000; let H = 1000, k = 1, tx = 0, ty = 0;
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;
const map = $('map');
const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const i in a) e.setAttribute(i, a[i]); p.append(e); return e; };
let world, pick, names, ring, back, you, X, Y, unX, unY;
const dots = new Map();

function build() {
  const {counties} = data();
  const pts = counties.flatMap(c => c.rings.flat()), xs = pts.map(p => p[0]), ys = pts.map(p => merc(p[1]));
  const x0 = Math.min(...xs), y1 = Math.max(...ys), m = 6, s = (W - 2 * m) / (Math.max(...xs) - x0);
  X = x => m + (x - x0) * s; Y = lat => m + (y1 - merc(lat)) * s;
  unX = x => x0 + (x - m) / s; unY = y => (Math.atan(Math.exp((y1 - (y - m) / s) * Math.PI / 180)) - Math.PI / 4) * 360 / Math.PI;
  H = Math.round((y1 - Math.min(...ys)) * s + 2 * m);
  map.setAttribute('viewBox', `0 0 ${W} ${H}`);
  world = el('g', {}, map);
  for (const c of counties) {
    const d = c.rings.map(r => 'M' + r.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L') + 'Z').join('');
    shapes.set(c.fips, el('path', {d, class: 'co', 'data-f': c.fips, 'fill-rule': 'evenodd'}, world));
  }
  pick = el('path', {id: 'pick', d: ''}, world);
  back = el('path', {id: 'reachback', d: ''}, world); ring = el('path', {id: 'reachline', d: ''}, world);
  for (const c of counties) dots.set(c.fips, el('circle', {class: 'dot', cx: X(c.main.at[1]).toFixed(1), cy: Y(c.main.at[0]).toFixed(1), r: 1}, world));
  you = el('circle', {id: 'you', r: 1}, world);
  names = el('g', {id: 'names'}, world);
  for (const c of counties) { const t = el('text', {x: X(c.center[0]).toFixed(1), y: Y(c.center[1]).toFixed(1)}, names); t.textContent = c.county; labels.set(c.fips, t); }
  new ResizeObserver(place).observe(map);
}

const unit = () => { const r = map.getBoundingClientRect(); return Math.min(r.width / W, r.height / H) || .36; };
function place() {
  tx = Math.min(0, Math.max(W * (1 - k), tx)); ty = Math.min(0, Math.max(H * (1 - k), ty));
  world.setAttribute('transform', `translate(${tx} ${ty}) scale(${k})`);
  const u = unit() * k;
  names.style.display = u >= .8 ? '' : 'none';
  names.setAttribute('font-size', (13 / u).toFixed(2));
  const {counties, near} = data(), on = drawn(), yx = on ? X(near.lng) : 0, yy = on ? Y(near.lat) : 0; for (const e of [you, ring, back]) e.style.display = on ? '' : 'none';
  if (on) you.setAttribute('r', (8 / u).toFixed(2));
  for (const c of counties) {   // a county's name sits above its courthouse dot when the dot is showing
    const f = c.fips, d = dots.get(f), t = labels.get(f), show = on && within(f), dy = show && Y(c.main.at[0]), by = show && Math.abs(X(c.main.at[1]) - yx) < 45 / u && yy < dy + 4 / u && yy > dy - 32 / u, y = show ? (by ? yy - 18 / u : dy - 15 / u) : Y(c.center[1]);
    d.style.display = show ? '' : 'none'; if (show) d.setAttribute('r', (5 / u).toFixed(2));
    t.setAttribute('x', (show ? X(c.main.at[1]) : X(c.center[0])).toFixed(1)); t.setAttribute('y', y.toFixed(1));
    t.style.opacity = on && !show ? .5 : '';
  }
  map.style.touchAction = k > 1.01 ? 'none' : 'pan-y';
  $('zout').disabled = k <= 1.01; $('zin').disabled = k >= 7.99;
}
function zoom(to, cx = W / 2, cy = H / 2) {
  to = Math.min(8, Math.max(1, to));
  tx = cx - (cx - tx) * to / k; ty = cy - (cy - ty) * to / k; k = to; place();
}
const at = (x, y) => { const r = map.getBoundingClientRect(), u = unit(); return [(x - r.left - (r.width - W * u) / 2) / u, (y - r.top - (r.height - H * u) / 2) / u]; };
function centred() {
  if (!data().open) return [W / 2, H / 2];
  const b = pick.getBBox(); return [(b.x + b.width / 2) * k + tx, (b.y + b.height / 2) * k + ty];
}
$('zin').onclick = () => zoom(k * 1.8, ...centred());
$('zout').onclick = () => zoom(k / 1.8);

const fingers = new Map(); let moved = false, start = null;
map.addEventListener('pointerdown', e => { if (!fingers.size) { moved = false; start = [e.clientX, e.clientY]; } fingers.set(e.pointerId, [e.clientX, e.clientY]); });
map.addEventListener('pointermove', e => {
  const old = fingers.get(e.pointerId); if (!old) return;
  const cur = [e.clientX, e.clientY];
  if (fingers.size === 1) {
    if (!moved && Math.hypot(cur[0] - start[0], cur[1] - start[1]) > 7) { moved = true; if (k > 1) try { map.setPointerCapture(e.pointerId); } catch {} }
    if (moved && k > 1) { const u = unit(); tx += (cur[0] - old[0]) / u; ty += (cur[1] - old[1]) / u; place(); }
  } else if (fingers.size === 2) {
    moved = true;
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
    const a = Math.hypot(old[0] - other[0], old[1] - other[1]), b = Math.hypot(cur[0] - other[0], cur[1] - other[1]);
    const p = at((old[0] + other[0]) / 2, (old[1] + other[1]) / 2), q = at((cur[0] + other[0]) / 2, (cur[1] + other[1]) / 2);
    if (a > 10) { zoom(k * b / a, ...p); tx += q[0] - p[0]; ty += q[1] - p[1]; place(); }
  }
  fingers.set(e.pointerId, cur);
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => fingers.delete(e.pointerId));
map.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, {passive: false});
map.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(k * Math.exp(-e.deltaY / 180), ...at(e.clientX, e.clientY)); } }, {passive: false});
map.addEventListener('click', e => { if (moved) return; if (data().picking) return drop(...at(e.clientX, e.clientY)); const f = e.target.dataset && e.target.dataset.f; if (f) open(f); });

function open(f) {   // on a phone the card comes up over the page, so the page moves up until the county can be seen again
  drawNow(() => shared.openCounty(f, 'map')); if (innerWidth >= 860) return;
  const over = pick.getBoundingClientRect().bottom + 12 - $('card').getBoundingClientRect().top;
  if (over > 0) scrollBy({top: over, behavior: still.matches ? 'auto' : 'smooth'});
}
addEventListener('keydown', e => { if (data().picking && e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.preventDefault(); shared.aim(false); } });   // before the card hears it

/* ---------- header ---------- */
$('note').addEventListener('click', e => {
  if (e.target.id === 'fresh') { note.finish(); settled().then(() => location.reload()); }
  if (e.target.id === 'backup') openMenu('zip');
  if (e.target.id === 'nopick') shared.aim(false);
});
$('goal').addEventListener('click', e => { const b = e.target.closest('button'); if (b) shared.setGoal(b.dataset.g); });
function paintGoal(n) {   // whose visits count: yours, or everyone's together
  $('goal').hidden = !data().friends.size;
  put($('g-mine'), `${n.mine} yours`); put($('g-all'), `${n.together} together`); for (const b of [$('g-mine'), $('g-all')]) b.setAttribute('aria-pressed', String(b.dataset.g === (together(data()) ? 'all' : 'mine')));
}

/* ---------- near me on the map ---------- */
let away = new Map(), circled = null, fitted = 0;   // away: miles from the starting point to each county's courthouse. circled, fitted: what the map was last drawn for
const drawn = () => nearing(data().near) && !data().picking;   // the map goes plain while waiting for a tap
const within = f => away.get(f) <= data().near.miles;

function measure() {   // draws the circle, after any change to the point or the distance
  const {near} = data(); if (near === circled || !nearing(near)) return; circled = near;
  you.setAttribute('cx', X(near.lng).toFixed(1)); you.setAttribute('cy', Y(near.lat).toFixed(1));
  const a = near.miles / 3958.8, r = Math.PI / 180, p = near.lat * r, d = [];
  for (let i = 0; i < 72; i++) {
    const t = i * 5 * r, q = Math.asin(Math.sin(p) * Math.cos(a) + Math.cos(p) * Math.sin(a) * Math.cos(t));
    d.push([X(near.lng + Math.atan2(Math.sin(t) * Math.sin(a) * Math.cos(p), Math.cos(a) - Math.sin(p) * Math.sin(q)) / r), Y(q / r)]);
  }
  for (const e of [ring, back]) e.setAttribute('d', 'M' + d.map(v => v[0].toFixed(1) + ' ' + v[1].toFixed(1)).join('L') + 'Z');
}
function fit() {   // zoom so the circle fills the map, ignoring any part of it outside Ohio
  fitted = data().fit; k = 1; tx = ty = 0;
  if (drawn()) {
    const ys = [...ring.getAttribute('d').matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)], xs = ys.map(m => +m[1]), zs = ys.map(m => +m[2]), pad = 24;
    const l = Math.max(0, Math.min(...xs) - pad), r = Math.min(W, Math.max(...xs) + pad), t = Math.max(0, Math.min(...zs) - pad), b = Math.min(H, Math.max(...zs) + pad);
    if (r > l && b > t) { k = Math.min(8, Math.max(1, Math.min(W / (r - l), H / (b - t)))); tx = W / 2 - (l + r) / 2 * k; ty = H / 2 - (t + b) / 2 * k; }
  }
}
function drop(x, y) {   // the tap that was waited for
  const lat = +unY((y - ty) / k).toFixed(4), lng = +unX((x - tx) / k).toFixed(4), town = nearest(data().towns, lat, lng);
  shared.moveNear({on: true, lat, lng, label: town ? 'your spot near ' + town : 'your spot', gps: false, setAt: ''});
}

/* ---------- drawing it all ---------- */
const put = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const line = (n, text, ...pairs) => {   // text, then any number of button id, label
  const want = text + pairs.join(); if (n.dataset.s === want) return; n.dataset.s = want; n.textContent = text;
  for (let i = 0; i < pairs.length; i += 2) { const b = document.createElement('button'); b.id = pairs[i]; b.textContent = pairs[i + 1]; n.append(' ', b); }
};

function paint() {
  const d = data(); if (!d.counties.length) return;
  const places = placesOf(d), n = totals(d), loose = notKept(d.visits, d.lastBackup);
  away = new Map(places.map(p => [p.id, p.miles]));
  measure(); if (d.fit !== fitted) fit(); place(); paintGoal(n); document.querySelector('.map').classList.toggle('picking', d.picking);
  for (const p of places) {
    const tone = p.visit ? ' lit' : p.friends.length ? ' pal' : '';
    shapes.get(p.id).setAttribute('class', 'co' + tone + (drawn() && !within(p.id) ? ' far' : ''));
    dots.get(p.id).setAttribute('class', 'dot' + tone);
    labels.get(p.id).setAttribute('class', tone.trim());
  }
  const c = $('count'), shown = d.ready ? String(n.goal) : ''; if (c.dataset.n !== shown) { c.dataset.n = shown; c.firstChild.data = (shown || '–') + ' '; }
  if (d.picking) line($('note'), 'Tap the map where you are.', 'nopick', 'Cancel');
  else if (d.trouble) line($('note'), d.trouble);
  else if (!d.ready) line($('note'), 'Loading your visits…');
  else if (d.update) line($('note'), 'A new version is ready.', 'fresh', 'Reload');
  else if (loose >= 5) line($('note'), `${loose} visits aren't backed up.`, 'backup', 'Back up');
  else line($('note'), n.goal === 88 ? (together(d) ? 'Together you have visited every one.' : 'You have visited every one.') : n.goal ? `${88 - n.goal} to go.` : "Tap a county once you've seen its courthouse.");

  pick.setAttribute('d', d.open ? shapes.get(d.open.id).getAttribute('d') : '');
}

/* ---------- start ---------- */
showScreens();   // what can be shown before the map has loaded
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('install').hidden = standalone || !/iPhone|iPad|iPod/.test(navigator.userAgent);
const get = u => fetch(u).then(r => { if (!r.ok) throw 0; return r.json(); });
try {
  const [list, sites, towns] = await Promise.all([get('counties.json'), get('courthouses.json'), get('towns.json').catch(() => [])]);
  const site = new Map(sites.map(s => [s.fips, s]));
  shared.setPlaces(list.map(c => ({...c, ...site.get(c.fips)})), towns);
  build(); place(); paint(); shared.watch(paint);
  await shared.load();
} catch { $('note').textContent = "The map didn't load. Check your signal and open the app again."; }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
clearPhoneCheck();
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) shared.updateReady(); });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}
