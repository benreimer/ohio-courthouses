// The screen: the map, the card, photos and near me. The list and the menu are in React, and the rest will follow one part at a time.
// What more than one screen needs is in state.ts. This file reads it, and changes it only through the actions there.
import {showScreens, openMenu} from './screens.tsx';
import {shared} from './state.ts';
import {friendsAt, nearing, placesOf, together, totals} from './places.ts';
import {photo, settled, clearPhoneCheck} from './store.js';
import {today, nice, when, okDate, about, route, newId, rec, notKept, num, gap, far, cap, nearest, findTowns, joined} from './logic.js';   // the rules, tested in tests/unit
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const still = matchMedia('(prefers-reduced-motion:reduce)');
const shapes = new Map(), labels = new Map();
const data = shared.get;   // the shared data as it is now
const now = f => data().visits.get(f) || null;   // a visit here is {d: date, n: notes, p: photo ids, at: when it last changed}
let edited = false, undo = null, from = null;   // about the open card only

document.addEventListener('visibilitychange', () => { if (document.hidden) commitNote(); else { paint(); follow(); } });
addEventListener('pagehide', () => commitNote());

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
map.addEventListener('click', e => { if (moved) return; if (picking) return drop(...at(e.clientX, e.clientY)); const f = e.target.dataset && e.target.dataset.f; if (f) open(f, 'map'); });

/* ---------- card ---------- */
let ask = false;   // waiting for a yes before removing a visit that has photos
function open(f, via) {
  commitNote(); if (f !== data().open) forget();
  const v = now(f);
  undo = null; edited = false; ask = false; from = via; $('card').scrollTop = 0;
  $('date').value = v ? v.d : today(); $('notes').value = v ? v.n : ''; $('oops').hidden = true;
  shared.openCounty(f); paint(); grow();
  if (via === 'list') $('card').focus({preventScroll: true});
  if (via === 'map' && innerWidth < 860) {
    const over = pick.getBoundingClientRect().bottom + 12 - $('card').getBoundingClientRect().top;
    if (over > 0) scrollBy({top: over, behavior: still.matches ? 'auto' : 'smooth'});
  }
}
function close() {
  commitNote(); forget();
  const f = data().open; undo = null; ask = false; shared.openCounty('');
  if (from === 'list' && f) document.querySelector(`#rows [data-f="${f}"]`)?.focus({preventScroll: true});
}
$('x').onclick = close;
addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;   // the menu closes itself
  if (picking) aim(false); else if (!$('big').hidden) shut(); else if (data().open) close(); });
$('date').addEventListener('input', () => { edited = true; });
$('date').addEventListener('change', () => {
  edited = true; undo = null; commitNote();
  const d = $('date').value, sel = data().open, v = now(sel);
  if (v && okDate(d) && d !== v.d) shared.saveVisit(sel, {...v, d}); else paint();
});
$('mark').onclick = () => {
  if (!edited) $('date').value = today();
  if (!okDate($('date').value)) return paint();
  undo = null; $('notes').value = ''; shared.saveVisit(data().open, rec($('date').value));
};
$('drop').onclick = () => {
  commitNote();
  if (now(data().open).p.length) { ask = true; return paint(); }
  remove();
};
function remove() {
  const sel = data().open, v = now(sel); ask = false; edited = false; $('date').value = today();
  undo = v.p.length ? null : v;
  shared.saveVisit(sel, null, {drop: v.p});
}
$('app').value = data().mapsApp;
$('app').addEventListener('change', () => shared.useMapsApp($('app').value));
$('seen').onclick = () => { const id = data().open + '-2'; shared.saveVisit(id, now(id) ? null : rec(today())); };
new ResizeObserver(() => document.body.style.setProperty('--card-h', $('card').offsetHeight + 'px')).observe($('card'));
$('say').addEventListener('click', e => {
  if (e.target.id === 'back') { const v = undo; undo = null; $('date').value = v.d; $('notes').value = v.n; edited = true; shared.saveVisit(data().open, v); grow(); }
  if (e.target.id === 'yes') remove();
  if (e.target.id === 'no') { ask = false; paint(); }
});
$('note').addEventListener('click', e => {
  if (e.target.id === 'fresh') { commitNote(); settled().then(() => location.reload()); }
  if (e.target.id === 'backup') openMenu('zip');
});

/* ---------- notes: saved a moment after typing stops, or as soon as the card or page closes ---------- */
let typing = 0, typedIn = null;
const grow = () => { const t = $('notes'); t.style.height = 'auto'; t.style.height = Math.min(220, t.scrollHeight + 2) + 'px'; };
$('notes').addEventListener('input', () => { grow(); typedIn = data().open; clearTimeout(typing); typing = setTimeout(commitNote, 1200); });
$('notes').addEventListener('blur', () => commitNote());
function commitNote() {
  if (!typing) return;
  clearTimeout(typing); typing = 0;
  const v = now(typedIn), n = $('notes').value;
  if (v && n !== v.n) shared.saveVisit(typedIn, {...v, n});
}
function refill() { const v = now(data().open); if (v) { $('date').value = v.d; $('notes').value = v.n; } paint(); }   // a restore may have changed the open card's visit

/* ---------- photos: shrunk to a JPEG, which also drops location data, and saved with the visit ---------- */
let working = 0;
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .82));
    if (!blob) throw 0;
    return blob.arrayBuffer();
  } finally { URL.revokeObjectURL(url); }
}
const urls = new Map();   // photo id -> address of the picture in memory, for the open card only
async function picture(id) {
  if (urls.has(id)) return urls.get(id);
  const p = await photo(id); if (!p) throw 0;
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([p.data], {type: 'image/jpeg'})));
  return urls.get(id);
}
const forget = () => { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); };
const oops = t => { $('oops').textContent = t; $('oops').hidden = !t; };
$('file').addEventListener('change', async () => {
  const f = data().open, files = [...$('file').files]; $('file').value = ''; oops(''); commitNote();
  let bad = 0; working += files.length; paint();
  for (const file of files) {
    let bytes = null; try { bytes = await shrink(file); } catch { bad++; }
    const v = now(f), id = newId(); working--;
    if (bytes && v) await shared.saveVisit(f, {...v, p: [...v.p, id]}, {add: [{id, type: 'image/jpeg', data: bytes}]}); else paint();
  }
  if (bad && data().open === f) oops(bad === 1 ? "One photo couldn't be read. Try saving it as a JPEG first." : `${bad} photos couldn't be read. Try saving them as JPEGs first.`);
});
async function view(e) {
  const b = e.target.closest('button'); if (!b || !b.dataset.p) return;
  shown = b.dataset.p; viewer = b; $('bigimg').alt = b.getAttribute('aria-label'); $('bin').hidden = e.currentTarget.id !== 'pics'; $('bin').textContent = 'Delete photo'; $('bin').className = ''; $('big').hidden = false; $('big').focus();
  try { $('bigimg').src = await picture(shown); } catch {}
}
let viewer = null;
$('pics').addEventListener('click', view); $('pals').addEventListener('click', view);
let shown = null;
const shut = () => { $('big').hidden = true; $('bigimg').removeAttribute('src'); shown = null; (viewer && viewer.isConnected ? viewer : $('card')).focus({preventScroll: true}); };
$('shut').onclick = shut;
$('bin').onclick = () => {
  if (!$('bin').className) { $('bin').className = 'sure'; $('bin').textContent = 'Delete for good'; return; }
  const sel = data().open, v = now(sel), id = shown;
  if (v) shared.saveVisit(sel, {...v, p: v.p.filter(p => p !== id)}, {drop: [id]});
  shut();
};
function paintPics(v) {
  const key = data().open + v.p.join() + '|' + working;
  if ($('pics').dataset.key === key) return;
  $('pics').dataset.key = key;
  for (const b of [...$('pics').children]) if (b.id !== 'add') b.remove();
  const words = (b, t) => { const m = document.createElement('em'); m.textContent = t; b.append(m); };
  v.p.forEach((id, n) => {
    const b = document.createElement('button'), i = document.createElement('img'); i.alt = ''; b.dataset.p = id; b.setAttribute('aria-label', `Photo ${n + 1} of ${v.p.length}`); b.append(i); $('pics').append(b);
    const gone = () => { i.remove(); words(b, 'Photo not available'); }; i.onerror = gone; picture(id).then(u => { i.src = u; }, gone);
  });
  if (working) { const b = document.createElement('span'); words(b, 'Saving…'); $('pics').append(b); }
}

/* ---------- friends on the map and the card ---------- */
$('goal').addEventListener('click', e => { const b = e.target.closest('button'); if (b) shared.setGoal(b.dataset.g); });
function paintGoal(n) {   // whose visits count: yours, or everyone's together
  $('goal').hidden = !data().friends.size;
  put($('g-mine'), `${n.mine} yours`); put($('g-all'), `${n.together} together`); for (const b of [$('g-mine'), $('g-all')]) b.setAttribute('aria-pressed', String(b.dataset.g === (together(data()) ? 'all' : 'mine')));
}
function paintPals() {   // friends' visits on the open card
  const sel = data().open, who = friendsAt(data(), sel), key = sel + who.map(p => p.id + p.name + p.mergedAt).join(); $('pals').hidden = !who.length;
  const two = friendsAt(data(), sel + '-2'); put($('seenby'), two.length ? `Seen by ${joined(two.map(p => p.name))}.` : '');
  if ($('pals').dataset.key === key) return; $('pals').dataset.key = key; $('pals').textContent = '';
  const h = document.createElement('h3'); h.textContent = who.length === 1 ? "A friend's visit" : "Friends' visits"; $('pals').append(h);
  for (const p of who) {
    const v = p.visits[sel], a = document.createElement('article'), t = document.createElement('p'), b = document.createElement('b'); b.textContent = p.name; t.append(b, ', ' + nice(v.visitedOn)); a.append(t);
    if (v.notes) { const n = document.createElement('p'); n.textContent = v.notes; a.append(n); }
    if (v.photoIds.length) {
      const d = document.createElement('div'); d.className = 'shots'; a.append(d);
      v.photoIds.forEach((id, i) => { const x = document.createElement('button'), g = document.createElement('img'); g.alt = ''; x.dataset.p = id; x.setAttribute('aria-label', `${p.name}'s photo ${i + 1} of ${v.photoIds.length}`); x.append(g); d.append(x); const bad = () => { x.textContent = 'Not available'; }; g.onerror = bad; picture(id).then(u => { g.src = u; }, bad); });
    }
    $('pals').append(a);
  }
}

/* ---------- near me: a starting point and a distance ----------
   The starting point is the phone's own location, a town, or a tap on the map. It stays on this phone and is left out of backups. */
let away = new Map(), finding = false, snag = '', picking = false, hits = [], hi = 0;
// away: miles from the starting point to each county's courthouse, as last drawn
const drawn = () => nearing(data().near) && !picking;   // the map goes plain while waiting for a tap
const within = f => away.get(f) <= data().near.miles;

function measure() {   // draws the circle, after any change to the point or the distance
  const {near} = data(); if (!nearing(near)) return;
  you.setAttribute('cx', X(near.lng).toFixed(1)); you.setAttribute('cy', Y(near.lat).toFixed(1));
  const a = near.miles / 3958.8, r = Math.PI / 180, p = near.lat * r, d = [];
  for (let i = 0; i < 72; i++) {
    const t = i * 5 * r, q = Math.asin(Math.sin(p) * Math.cos(a) + Math.cos(p) * Math.sin(a) * Math.cos(t));
    d.push([X(near.lng + Math.atan2(Math.sin(t) * Math.sin(a) * Math.cos(p), Math.cos(a) - Math.sin(p) * Math.sin(q)) / r), Y(q / r)]);
  }
  for (const e of [ring, back]) e.setAttribute('d', 'M' + d.map(v => v[0].toFixed(1) + ' ' + v[1].toFixed(1)).join('L') + 'Z');
}
function fit() {   // zoom so the circle fills the map, ignoring any part of it outside Ohio
  k = 1; tx = ty = 0;
  if (nearing(data().near)) {
    const ys = [...ring.getAttribute('d').matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)], xs = ys.map(m => +m[1]), zs = ys.map(m => +m[2]), pad = 24;
    const l = Math.max(0, Math.min(...xs) - pad), r = Math.min(W, Math.max(...xs) + pad), t = Math.max(0, Math.min(...zs) - pad), b = Math.min(H, Math.max(...zs) + pad);
    if (r > l && b > t) { k = Math.min(8, Math.max(1, Math.min(W / (r - l), H / (b - t)))); tx = W / 2 - (l + r) / 2 * k; ty = H / 2 - (t + b) / 2 * k; }
  }
  place();
}
function change(part, refit = true) { shared.moveNear(part); measure(); if (refit) fit(); }

function locate(quiet) {   // asks the phone where it is; quiet means don't show a failure, because nobody tapped anything
  if (finding) return;
  if (!navigator.geolocation) { snag = "This browser can't read your location. Type a town or tap the map."; return paint(); }
  finding = true; snag = ''; paint();
  let over = false; const end = f => { if (over) return; over = true; clearTimeout(t); finding = false; f(); paint(); };
  const fail = why => end(() => { if (!quiet) snag = why; });
  const t = setTimeout(() => fail("The phone didn't answer. Try again, or type a town."), 45000);   // long, because the permission question may be on screen
  navigator.geolocation.getCurrentPosition(p => {
    const lat = +p.coords.latitude.toFixed(5), lng = +p.coords.longitude.toFixed(5);
    if (!num(lat, 36, 45) || !num(lng, -90, -75)) return fail("You're a long way from Ohio. Type a town to start from instead.");
    end(() => { const {near} = data(), moved = near.lat === undefined || !near.gps || gap(lat, lng, near.lat, near.lng) > .25; change({on: true, lat, lng, label: 'where you are', gps: true, setAt: new Date().toISOString()}, moved); });
  }, e => fail(e.code === 1 ? "The phone didn't allow it. Check Location Services in the phone's settings, or type a town." : "The phone couldn't find where you are. Try again outside, or type a town."),
  {enableHighAccuracy: true, timeout: 12000, maximumAge: 0});
}
async function follow() {   // back in the app: refresh the position, but only if the phone won't have to ask again
  const {near} = data(); if (!near.on || !near.gps || Date.now() - Date.parse(near.setAt || 0) < 60000) return;
  try { if ((await navigator.permissions.query({name: 'geolocation'})).state === 'granted') locate(true); } catch {}
}
$('me').onclick = () => { aim(false); locate(); };

const startAt = (lat, lng, label) => (snag = '', change({on: true, lat, lng, label, gps: false, setAt: ''}));
$('nearon').onclick = () => { snag = ''; change({on: true}); $('nearin').focus({preventScroll: true}); const {near} = data(); if (near.lat === undefined || near.gps) locate(); };
$('nearoff').onclick = () => { aim(false); change({on: false}); $('nearon').focus({preventScroll: true}); };
$('slide').addEventListener('input', () => { $('miles').value = $('slide').value; change({miles: +$('slide').value}); });
$('miles').addEventListener('input', () => { const n = Math.round(+$('miles').value); if (n >= 1 && n <= 300) change({miles: n}); });
$('miles').addEventListener('change', () => { const n = Math.round(+$('miles').value); if ($('miles').value && n > 300) change({miles: 300}); $('miles').value = data().near.miles; });
$('miles').addEventListener('keydown', e => { if (e.key === 'Enter') $('miles').blur(); });
$('miles').addEventListener('focus', () => $('miles').select());

function suggest() {
  const found = findTowns(data().towns, $('town').value), q = !!found; hits = found || [];
  hi = 0; $('hits').textContent = '';
  hits.forEach((t, i) => { const li = document.createElement('li'); li.id = 'hit' + i; li.setAttribute('role', 'option'); li.textContent = t[0]; $('hits').append(li); });
  if (q && !hits.length) { const li = document.createElement('li'); li.className = 'no'; li.textContent = 'No town by that name here. Try a bigger one nearby, or use the map.'; $('hits').append(li); }
  $('hits').hidden = !q; mark();
}
function mark() {
  [...$('hits').children].forEach((li, i) => hits.length && li.setAttribute('aria-selected', String(i === hi)));
  $('town').setAttribute('aria-expanded', String(!$('hits').hidden));
  if (!$('hits').hidden && hits.length) $('town').setAttribute('aria-activedescendant', 'hit' + hi); else $('town').removeAttribute('aria-activedescendant');
}
const shutHits = () => { $('hits').hidden = true; hits = []; mark(); };
function choose(i) { const t = hits[i]; if (!t) return; shutHits(); $('town').blur(); startAt(t[1], t[2], t[0]); }
$('town').addEventListener('focus', () => $('town').select());
$('town').addEventListener('input', suggest);
$('town').addEventListener('blur', () => { shutHits(); paint(); });
$('town').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); choose(hi); }
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) { e.preventDefault(); hi = (hi + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; mark(); }
  else if (e.key === 'Escape' && !$('hits').hidden) { e.preventDefault(); shutHits(); }
});
$('hits').addEventListener('mousedown', e => e.preventDefault());   // keep the keyboard focus in the box until a town is chosen
$('hits').addEventListener('click', e => { const li = e.target.closest('li[role=option]'); if (li) choose([...$('hits').children].indexOf(li)); });

function aim(on) {   // the next tap on the map sets the starting point
  if (picking === on) return;
  picking = on; document.querySelector('.map').classList.toggle('picking', on);
  if (on) { close(); k = 1; tx = ty = 0; place(); scrollTo({top: 0, behavior: still.matches ? 'auto' : 'smooth'}); } else fit();
  paint();
}
$('spot').onclick = () => aim(!picking);
$('note').addEventListener('click', e => { if (e.target.id === 'nopick') aim(false); });
function drop(x, y) {
  const lat = +unY((y - ty) / k).toFixed(4), lng = +unX((x - tx) / k).toFixed(4);
  const town = nearest(data().towns, lat, lng);
  picking = false; document.querySelector('.map').classList.remove('picking');
  startAt(lat, lng, town ? 'your spot near ' + town : 'your spot');
}
function paintNear(places) {
  const {near, towns, ready} = data(), on = nearing(near);
  $('nearon').hidden = near.on; $('nearin').hidden = !near.on;
  if (!near.on) return;
  put($('spot'), picking ? 'Cancel' : 'Tap the map'); put($('me'), finding ? 'Finding you…' : on && near.gps ? 'Update my location' : 'Use my location'); $('me').disabled = finding;
  if (document.activeElement !== $('town')) $('town').value = near.label ? cap(near.label) : '';
  if (document.activeElement !== $('miles')) $('miles').value = near.miles;
  $('slide').value = near.miles; $('slide').setAttribute('aria-valuetext', near.miles + ' miles');
  put($('hint'), snag || (finding ? '' : !on ? 'Use your location, tap your spot on the map, or type a town.' : near.gps ? `Near ${nearest(towns, near.lat, near.lng)}${when(near.setAt) ? ', found ' + when(near.setAt) : ''}.` : ''));
  $('hint').hidden = !$('hint').textContent; $('crow').hidden = !on;
  if (!on) return put($('found'), '');
  const list = [...places].sort((a, b) => a.miles - b.miles), n = list.filter(p => p.miles <= near.miles), left = n.filter(p => !p.been).length, m = near.miles === 1 ? '1 mile' : near.miles + ' miles';
  put($('found'), n.length ? `${n.length === 1 ? '1 courthouse' : n.length + ' courthouses'} within ${m} of ${near.label}${!ready ? '' : left === n.length ? ', none visited yet' : left ? `, ${left} not visited` : n.length === 1 ? ', already visited' : ', all visited'}.`
    : `No courthouses within ${m} of ${near.label}. The closest is ${list[0].county} County, ${far(list[0].miles).toLowerCase()} away.`);
}

/* ---------- drawing it all ---------- */
const put = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const line = (n, text, ...pairs) => {   // text, then any number of button id, label
  const want = text + pairs.join(); if (n.dataset.s === want) return; n.dataset.s = want; n.textContent = text;
  for (let i = 0; i < pairs.length; i += 2) { const b = document.createElement('button'); b.id = pairs[i]; b.textContent = pairs[i + 1]; n.append(' ', b); }
};

function paint() {
  const d = data(); if (!d.counties.length) return;
  const nr = nearing(d.near), places = placesOf(d), n = totals(d), loose = notKept(d.visits, d.lastBackup);
  away = new Map(places.map(p => [p.id, p.miles]));
  paintNear(places); paintGoal(n);
  for (const p of places) {
    const tone = p.visit ? ' lit' : p.friends.length ? ' pal' : '';
    shapes.get(p.id).setAttribute('class', 'co' + tone + (drawn() && !within(p.id) ? ' far' : ''));
    dots.get(p.id).setAttribute('class', 'dot' + tone);
    labels.get(p.id).setAttribute('class', tone.trim());
  }
  if ($('app').value !== d.mapsApp) $('app').value = d.mapsApp;
  const c = $('count'), shown = d.ready ? String(n.goal) : ''; if (c.dataset.n !== shown) { c.dataset.n = shown; c.firstChild.data = (shown || '–') + ' '; }
  if (picking) line($('note'), 'Tap the map where you are.', 'nopick', 'Cancel');
  else if (d.trouble) line($('note'), d.trouble);
  else if (!d.ready) line($('note'), 'Loading your visits…');
  else if (d.update) line($('note'), 'A new version is ready.', 'fresh', 'Reload');
  else if (loose >= 5) line($('note'), `${loose} visits aren't backed up.`, 'backup', 'Back up');
  else line($('note'), n.goal === 88 ? (together(d) ? 'Together you have visited every one.' : 'You have visited every one.') : n.goal ? `${88 - n.goal} to go.` : "Tap a county once you've seen its courthouse.");

  const sel = d.open; $('card').hidden = !sel; document.body.classList.toggle('open', !!sel);
  pick.setAttribute('d', sel ? shapes.get(sel).getAttribute('d') : '');
  if (!sel) return;
  const c1 = d.byCode.get(sel), my = now(sel), on = !!my, v = $('date').value;
  paintPals();
  put($('who'), c1.main.name); put($('where'), `${c1.main.street}, ${c1.main.city}`); put($('fact'), about(c1.main) + (nr ? ` ${far(away.get(sel))} from ${d.near.label}.` : '')); $('go').href = route(d.mapsApp, c1.main);
  const two = c1.also && c1.also[0], two2 = now(sel + '-2'), on2 = !!two2;
  $('also').hidden = !two;
  if (two) {
    put($('name2'), two.name); put($('where2'), `${two.street}, ${two.city}`); put($('fact2'), about(two)); $('go2').href = route(d.mapsApp, two);
    $('seen').setAttribute('aria-pressed', String(on2)); $('seen').disabled = !d.ready;
    put($('seen'), on2 ? 'Seen ' + nice(two2.d) : 'Mark this one seen');
  }
  $('date').max = today(); $('mark').hidden = on; $('drop').hidden = !on; $('mark').disabled = $('date').disabled = $('drop').disabled = !d.ready;
  $('more').hidden = !on; $('notes').disabled = !d.ready;
  if (on) { if (!typing && !d.trouble && document.activeElement !== $('notes') && $('notes').value !== my.n) { $('notes').value = my.n; grow(); } paintPics(my); }
  if (!d.ready) line($('say'), d.trouble || 'Loading your visits…');
  else if (ask) line($('say'), `Remove this visit and delete its ${my && my.p.length === 1 ? 'photo' : (my ? my.p.length : 0) + ' photos'} for good?`, 'yes', 'Remove', 'no', 'Keep');
  else if (edited && !okDate(v)) line($('say'), v ? "Pick a date that isn't in the future." : 'Pick a date.');
  else if (d.trouble) line($('say'), d.trouble);
  else if (undo) line($('say'), 'Visit removed.', 'back', 'Undo');
  else line($('say'), on ? 'Saved.' : '');
}

/* ---------- start ---------- */
showScreens({onOpen: f => open(f, 'list'), finishTyping: commitNote, restored: refill});   // what can be shown before the map has loaded
let pals = '';
function changed() {   // after every change to the shared data
  const key = [...data().friends.values()].map(p => p.id + p.mergedAt).join(); if (key !== pals) { pals = key; forget(); }   // a friend's photos are not what they were
  paint();
}
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('install').hidden = standalone || !/iPhone|iPad|iPod/.test(navigator.userAgent);
const get = u => fetch(u).then(r => { if (!r.ok) throw 0; return r.json(); });
try {
  const [list, sites, towns] = await Promise.all([get('counties.json'), get('courthouses.json'), get('towns.json').catch(() => [])]);
  const site = new Map(sites.map(s => [s.fips, s]));
  shared.setPlaces(list.map(c => ({...c, ...site.get(c.fips)})), towns);
  build(); place(); paint(); shared.watch(changed);
  await shared.load();
  measure(); fit(); follow();
} catch { $('note').textContent = "The map didn't load. Check your signal and open the app again."; }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
clearPhoneCheck();
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) shared.updateReady(); });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}
