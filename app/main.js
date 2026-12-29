// The screen: the map, the card, photos, backup, friends and near me. The list is in List.tsx, and the rest will follow it one part at a time.
import {makeZip} from './zip.js';
import {showList} from './screens.tsx';
import * as store from './store.js';
import {today, nice, when, isStamp, isDate, okDate, known, full, about, APPS, route, isId, random, newId, rec, notKept, num, clean, gap, far, cap, nearest, findTowns,
  logged, csv, photoFile, entry, backupText, readBackup, unreadable, planRestore, restoredText, joined, tidyName, mains, planMerge, oldPhotos, mergedText} from './logic.js';   // the rules, tested in tests/unit
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const still = matchMedia('(prefers-reduced-motion:reduce)');
const iPhone = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
let app = iPhone ? 'apple' : 'google';
let counties = [], by = new Map(), shapes = new Map(), labels = new Map();
let sel = null, edited = false, undo = null, from = null;

/* ---------- what is in memory. store.js keeps the copy on the phone ----------
   A visit here is {d: date, n: notes, p: photo ids, at: when it last changed}. */
const saved = new Map(), friends = new Map();
let me = '', goal = 'mine';   // me: a random id that marks this phone's backups, so a friend's app knows whose they are
let ready = false, trouble = '', lastBackup = '';
const now = f => saved.get(f) || null;
const palsAt = f => [...friends.values()].filter(p => Object.hasOwn(p.visits, f));
const together = () => goal === 'all' && friends.size > 0;
const been = f => !!now(f) || (together() && palsAt(f).length > 0);   // counts toward the goal that is switched on

function save(f, v, purge = [], add = []) {   // shown at once, and taken back if the phone can't write it
  const old = saved.get(f); if (v) v = {...v, at: new Date().toISOString()};
  if (v) saved.set(f, v); else saved.delete(f);
  const job = store.saveVisit(f, v, {add, drop: purge});   // before drawing, so the card asks for a new photo after it is saved
  trouble = ''; paint();
  return job.then(() => true, e => {
    if (saved.get(f) === (v || undefined)) { if (old) saved.set(f, old); else saved.delete(f); }
    trouble = store.why(e); paint(); return false;
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) commitNote(); else { paint(); follow(); } });
addEventListener('pagehide', () => commitNote());

async function load() {
  const {visits, settings: get, friends: pals} = await store.loadAll();
  for (const v of visits) if (known(v.id, by) && isDate(v.visitedOn)) saved.set(v.id, rec(v.visitedOn, v.notes, v.photoIds, v.updatedAt));
  if (Object.hasOwn(APPS, get.mapsApp)) app = $('app').value = get.mapsApp;
  if (isStamp(get.lastBackup)) lastBackup = get.lastBackup;
  near = clean(get.near) || near;
  for (const p of pals) friends.set(p.id, p);
  if (get.goal === 'all') goal = 'all';
  me = isId(get.me) ? get.me : ''; if (!me) store.setSetting('me', me = 'u-' + random(8));
}

/* ---------- drawing ---------- */
const W = 1000; let H = 1000, k = 1, tx = 0, ty = 0;
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;
const map = $('map');
const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const i in a) e.setAttribute(i, a[i]); p.append(e); return e; };
let world, pick, names, ring, back, you, X, Y, unX, unY;
const dots = new Map();

function build() {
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
  const on = drawn(), yx = on ? X(near.lng) : 0, yy = on ? Y(near.lat) : 0; for (const e of [you, ring, back]) e.style.display = on ? '' : 'none';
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
  if (!sel) return [W / 2, H / 2];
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
  commitNote(); if (f !== sel) forget();
  const v = now(f);
  sel = f; undo = null; edited = false; ask = false; from = via; $('card').scrollTop = 0;
  $('date').value = v ? v.d : today(); $('notes').value = v ? v.n : ''; $('oops').hidden = true;
  paint(); grow();
  if (via === 'list') $('card').focus({preventScroll: true});
  if (via === 'map' && innerWidth < 860) {
    const over = pick.getBoundingClientRect().bottom + 12 - $('card').getBoundingClientRect().top;
    if (over > 0) scrollBy({top: over, behavior: still.matches ? 'auto' : 'smooth'});
  }
}
function close() {
  commitNote(); forget();
  const f = sel; sel = null; undo = null; ask = false; paint();
  if (from === 'list' && f) document.querySelector(`#rows [data-f="${f}"]`)?.focus({preventScroll: true});
}
$('x').onclick = close;
addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (picking) aim(false); else if (!$('big').hidden) shut(); else if (sel) close(); });
$('date').addEventListener('input', () => { edited = true; });
$('date').addEventListener('change', () => {
  edited = true; undo = null; commitNote();
  const d = $('date').value, v = now(sel);
  if (v && okDate(d) && d !== v.d) save(sel, {...v, d}); else paint();
});
$('mark').onclick = () => {
  if (!edited) $('date').value = today();
  if (!okDate($('date').value)) return paint();
  undo = null; $('notes').value = ''; save(sel, rec($('date').value));
};
$('drop').onclick = () => {
  commitNote();
  if (now(sel).p.length) { ask = true; return paint(); }
  remove();
};
function remove() {
  const v = now(sel); ask = false; edited = false; $('date').value = today();
  undo = v.p.length ? null : v;
  save(sel, null, v.p);
}
$('app').value = app;
$('app').addEventListener('change', () => { app = $('app').value; store.setSetting('mapsApp', app); paint(); });
$('seen').onclick = () => { const id = sel + '-2'; save(id, now(id) ? null : rec(today())); };
new ResizeObserver(() => document.body.style.setProperty('--card-h', $('card').offsetHeight + 'px')).observe($('card'));
$('say').addEventListener('click', e => {
  if (e.target.id === 'back') { const v = undo; undo = null; $('date').value = v.d; $('notes').value = v.n; edited = true; save(sel, v); grow(); }
  if (e.target.id === 'yes') remove();
  if (e.target.id === 'no') { ask = false; paint(); }
});
$('note').addEventListener('click', e => {
  if (e.target.id === 'fresh') { commitNote(); store.settled().then(() => location.reload()); }
  if (e.target.id === 'backup') { $('export').scrollIntoView({behavior: still.matches ? 'auto' : 'smooth'}); $('zip').focus({preventScroll: true}); }
});

/* ---------- notes: saved a moment after typing stops, or as soon as the card or page closes ---------- */
let typing = 0, typedIn = null;
const grow = () => { const t = $('notes'); t.style.height = 'auto'; t.style.height = Math.min(220, t.scrollHeight + 2) + 'px'; };
$('notes').addEventListener('input', () => { grow(); typedIn = sel; clearTimeout(typing); typing = setTimeout(commitNote, 1200); });
$('notes').addEventListener('blur', () => commitNote());
function commitNote() {
  if (!typing) return;
  clearTimeout(typing); typing = 0;
  const v = now(typedIn), n = $('notes').value;
  if (v && n !== v.n) save(typedIn, {...v, n});
}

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
  const p = await store.photo(id); if (!p) throw 0;
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([p.data], {type: 'image/jpeg'})));
  return urls.get(id);
}
const forget = () => { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); };
const oops = t => { $('oops').textContent = t; $('oops').hidden = !t; };
$('file').addEventListener('change', async () => {
  const f = sel, files = [...$('file').files]; $('file').value = ''; oops(''); commitNote();
  let bad = 0; working += files.length; paint();
  for (const file of files) {
    let data = null; try { data = await shrink(file); } catch { bad++; }
    const v = now(f), id = newId(); working--;
    if (data && v) await save(f, {...v, p: [...v.p, id]}, [], [{id, type: 'image/jpeg', data}]); else paint();
  }
  if (bad && sel === f) oops(bad === 1 ? "One photo couldn't be read. Try saving it as a JPEG first." : `${bad} photos couldn't be read. Try saving them as JPEGs first.`);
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
  const v = now(sel), id = shown;
  if (v) save(sel, {...v, p: v.p.filter(p => p !== id)}, [id]);
  shut();
};
function paintPics(v) {
  const key = sel + v.p.join() + '|' + working;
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

/* ---------- backup, restore and spreadsheet ---------- */
async function backup() {
  const files = [], visits = [];
  for (const x of logged(counties, saved)) {
    const {c, v} = x, photos = [];
    for (const id of v ? v.p : []) {
      const p = await store.photo(id); if (!p) continue;
      const file = photoFile(c, v, id); files.push([file, new Uint8Array(p.data)]); photos.push({id, file});
    }
    visits.push(entry(x, photos));
  }
  const text = backupText(me, visits, new Date().toISOString());
  return makeZip([['visits.json', new TextEncoder().encode(text)], ...files]);
}
const tell = t => put($('told'), t);
let waiting = null;   // a finished file the phone wants a fresh tap for
async function give(file) {
  const phone = iPhone || /Android/.test(navigator.userAgent);
  if (phone && navigator.canShare && navigator.canShare({files: [file]})) {
    try { await navigator.share({files: [file]}); return true; }
    catch (e) {
      if (e && e.name === 'AbortError') { tell('Nothing was saved.'); return false; }
      if (e && e.name === 'NotAllowedError' && waiting !== file) { waiting = file; tell('Your backup is ready. Tap Save backup file.'); put($('zip'), 'Save backup file'); return false; }
    }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  return true;
}
let packing = false;
$('zip').onclick = async () => {
  if (packing) return; packing = true; commitNote(); tell(waiting ? '' : 'Making your backup…');
  try {
    await store.settled();
    const file = waiting || new File([await backup()], `ohio-courthouse-backup-${today()}.zip`, {type: 'application/zip'}), at = waiting ? waitingAt : new Date().toISOString(); waitingAt = at;
    if (await give(file)) { lastBackup = at; store.setSetting('lastBackup', at); tell(`Made ${file.name}.`); waiting = null; }
    else if (waiting !== file) waiting = null;
    if (!waiting) put($('zip'), 'Back up');
  } catch { tell("The backup couldn't be made. Close the app, open it again and retry."); }
  packing = false; paint();
};
let waitingAt = '';
$('csv').onclick = async () => { commitNote(); tell(''); const name = `ohio-courthouse-visits-${today()}.csv`; if (await give(new File([csv(logged(counties, saved))], name, {type: 'text/csv'}))) tell(`Made ${name}.`); waiting = null; put($('zip'), 'Back up'); };

async function restore(b) {
  const plan = planRestore(b, by, saved); await store.applyRestore(plan);
  for (const [id, v] of plan.take) saved.set(id, v);
  if (b.owner && b.owner !== me && !lastBackup) store.setSetting('me', me = b.owner);   // a new phone carries on as the same person
  return restoredText(plan);
}
let asked = null;   // a backup from another phone, waiting for "mine" or "a friend's"
async function bring(b) {
  tell('Restoring…');
  try { await store.settled(); tell(await restore(b)); trouble = ''; }
  catch (e) { tell(store.why(e, 'The phone is out of storage, so nothing was restored.', "That file couldn't be restored. Nothing was changed.")); }
  if (sel) { const v = now(sel); if (v) { $('date').value = v.d; $('notes').value = v.n; } } paint();
}
$('old').addEventListener('change', async () => {
  const f = $('old').files[0]; $('old').value = ''; if (!f) return;
  commitNote(); asked = null; let b;
  try { b = readBackup(await f.arrayBuffer()); } catch (e) { return tell(unreadable(f.name, e)); }
  if (b.owner && b.owner !== me) { asked = b; return line($('told'), 'That backup was made on another phone. Whose is it?', 'ismine', 'Mine', 'istheirs', "A friend's"); }
  bring(b);
});
$('told').addEventListener('click', e => {
  const b = asked; if (!b || !/^is(mine|theirs)$/.test(e.target.id)) return; asked = null; tell('');
  if (e.target.id === 'ismine') bring(b); else { $('friends').scrollIntoView({behavior: still.matches ? 'auto' : 'smooth'}); meet(b); }
});

/* ---------- friends: a copy of each friend's last backup file, never mixed into your own visits ---------- */
const say = t => put($('met'), t);
let form = null;   // what the name form is for: {b: a file to merge} or {id: a friend to rename}
const named = n => [...friends.values()].find(p => p.name.toLowerCase() === n.toLowerCase());
function meet(b) {   // known by the id in the file, or else by the name you type
  if (b.owner && b.owner === me) return say("That's your own backup. Use Restore for that one.");
  const p = b.owner && [...friends.values()].find(p => p.owner === b.owner);
  if (p) return merge(b, p);
  say(''); form = {b}; put($('palask'), 'Whose file is this?'); put($('palok'), 'Merge'); $('palname').value = '';
  put($('palhint'), friends.size ? `To replace a list you already have, type the same name: ${[...friends.values()].map(p => p.name).join(', ')}.` : 'Next time, this app will know the file is theirs.');
  paint(); $('palname').focus();
}
async function merge(b, old, name) {
  const id = old ? old.id : 'f-' + random(4), {visits, photos, missing} = planMerge(b, by, id);
  if (!Object.keys(visits).length) return say('There are no visits in that file, so nothing was merged.');
  const p = {id, name: old ? old.name : name, owner: b.owner || (old ? old.owner : ''), mergedAt: new Date().toISOString(), visits};
  try { await store.saveFriend(p, {add: photos, drop: oldPhotos(old, photos)}); } catch (e) { return say(store.why(e, 'The phone is out of storage, so nothing was merged.')); }
  friends.set(id, p); forget();
  say(mergedText(p.name, old, visits, missing));
  paint();
}
$('pal').addEventListener('change', async () => {
  const f = $('pal').files[0]; $('pal').value = ''; if (!f) return;
  commitNote(); form = null; say('Reading the file…'); paint();
  let b; try { b = readBackup(await f.arrayBuffer()); } catch (e) { return say(unreadable(f.name, e)); }
  meet(b);
});
$('whose').addEventListener('submit', async e => {
  e.preventDefault(); const n = tidyName($('palname').value), f = form; if (!f) return;
  if (!n) return $('palname').focus();
  $('palname').blur();
  if (f.b) { form = null; paint(); return merge(f.b, named(n), n); }
  const other = named(n); if (other && other.id !== f.id) return put($('palhint'), `You already have a friend called ${other.name}.`);
  const p = {...friends.get(f.id), name: n}; form = null;
  try { await store.saveFriend(p); friends.set(p.id, p); } catch (e) { say(store.why(e)); } paint();
});
$('palno').onclick = () => { form = null; paint(); };
let sure = '';   // the friend whose Remove was tapped once
$('pallist').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const p = friends.get(b.dataset.p), what = b.dataset.do; say('');
  if (what === 'name') { form = {id: p.id}; put($('palask'), 'New name'); put($('palok'), 'Save'); put($('palhint'), ''); $('palname').value = p.name; paint(); return $('palname').focus(); }
  if (what === 'drop' && sure !== p.id) { sure = p.id; return paint(); }
  sure = '';
  if (what === 'drop') try {
    await store.removeFriend(p); friends.delete(p.id); forget(); say(`Removed ${p.name}'s visits. Yours are unchanged.`);
  } catch (e) { say(store.why(e)); }
  paint();
});
$('goal').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { goal = b.dataset.g; store.setSetting('goal', goal); paint(); } });
function paintFriends(mine) {
  $('goal').hidden = !friends.size; $('whose').hidden = !form;
  const all = counties.reduce((t, c) => t + (!!now(c.fips) || palsAt(c.fips).length > 0), 0);
  put($('g-mine'), `${mine} yours`); put($('g-all'), `${all} together`); for (const b of [$('g-mine'), $('g-all')]) b.setAttribute('aria-pressed', String(b.dataset.g === (together() ? 'all' : 'mine')));
  const list = [...friends.values()].sort((a, b) => a.name.localeCompare(b.name)), key = JSON.stringify(list.map(p => [p.id, p.name, p.mergedAt])) + sure; if ($('pallist').dataset.key === key) return; $('pallist').dataset.key = key; $('pallist').textContent = '';
  for (const p of list) {
    const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('b'), m = document.createElement('small'), n = mains(p.visits).length;
    b.textContent = p.name; m.textContent = `${n === 1 ? '1 visit' : n + ' visits'}, merged ${when(p.mergedAt)}`; s.append(b, m); li.append(s);
    for (const [what, text] of [['name', 'Rename'], ['drop', sure === p.id ? 'Remove for good' : 'Remove']]) { const x = document.createElement('button'); x.dataset.do = what; x.dataset.p = p.id; x.textContent = text; x.setAttribute('aria-label', `${text} ${p.name}`); li.append(x); }
    $('pallist').append(li);
  }
}
function paintPals() {   // friends' visits on the open card
  const who = palsAt(sel), key = sel + who.map(p => p.id + p.name + p.mergedAt).join(); $('pals').hidden = !who.length;
  const two = palsAt(sel + '-2'); put($('seenby'), two.length ? `Seen by ${joined(two.map(p => p.name))}.` : '');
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
let near = {on: false, miles: 50}, away = new Map(), towns = [], finding = false, snag = '', picking = false, hits = [], hi = 0;
const nearing = () => near.on && near.lat !== undefined;
const drawn = () => nearing() && !picking;   // the map goes plain while waiting for a tap
const within = f => away.get(f) <= near.miles;

function measure() {   // after any change to the point or the distance
  away = new Map(near.lat === undefined ? [] : counties.map(c => [c.fips, gap(near.lat, near.lng, ...c.main.at)]));
  if (!nearing()) return;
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
  if (nearing()) {
    const ys = [...ring.getAttribute('d').matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)], xs = ys.map(m => +m[1]), zs = ys.map(m => +m[2]), pad = 24;
    const l = Math.max(0, Math.min(...xs) - pad), r = Math.min(W, Math.max(...xs) + pad), t = Math.max(0, Math.min(...zs) - pad), b = Math.min(H, Math.max(...zs) + pad);
    if (r > l && b > t) { k = Math.min(8, Math.max(1, Math.min(W / (r - l), H / (b - t)))); tx = W / 2 - (l + r) / 2 * k; ty = H / 2 - (t + b) / 2 * k; }
  }
  place();
}
let keepT = 0;
function change(part, refit = true) {
  near = clean({...near, ...part});
  clearTimeout(keepT); keepT = setTimeout(() => store.setSetting('near', near), 400);
  measure(); if (refit) fit(); paint();
}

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
    end(() => { const moved = near.lat === undefined || !near.gps || gap(lat, lng, near.lat, near.lng) > .25; change({on: true, lat, lng, label: 'where you are', gps: true, setAt: new Date().toISOString()}, moved); });
  }, e => fail(e.code === 1 ? "The phone didn't allow it. Check Location Services in the phone's settings, or type a town." : "The phone couldn't find where you are. Try again outside, or type a town."),
  {enableHighAccuracy: true, timeout: 12000, maximumAge: 0});
}
async function follow() {   // back in the app: refresh the position, but only if the phone won't have to ask again
  if (!near.on || !near.gps || Date.now() - Date.parse(near.setAt || 0) < 60000) return;
  try { if ((await navigator.permissions.query({name: 'geolocation'})).state === 'granted') locate(true); } catch {}
}
$('me').onclick = () => { aim(false); locate(); };

const startAt = (lat, lng, label) => (snag = '', change({on: true, lat, lng, label, gps: false, setAt: ''}));
$('nearon').onclick = () => { snag = ''; change({on: true}); $('nearin').focus({preventScroll: true}); if (near.lat === undefined || near.gps) locate(); };
$('nearoff').onclick = () => { aim(false); change({on: false}); $('nearon').focus({preventScroll: true}); };
$('slide').addEventListener('input', () => { $('miles').value = $('slide').value; change({miles: +$('slide').value}); });
$('miles').addEventListener('input', () => { const n = Math.round(+$('miles').value); if (n >= 1 && n <= 300) change({miles: n}); });
$('miles').addEventListener('change', () => { const n = Math.round(+$('miles').value); if ($('miles').value && n > 300) change({miles: 300}); $('miles').value = near.miles; });
$('miles').addEventListener('keydown', e => { if (e.key === 'Enter') $('miles').blur(); });
$('miles').addEventListener('focus', () => $('miles').select());

function suggest() {
  const found = findTowns(towns, $('town').value), q = !!found; hits = found || [];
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
  const town = nearest(towns, lat, lng);
  picking = false; document.querySelector('.map').classList.remove('picking');
  startAt(lat, lng, town ? 'your spot near ' + town : 'your spot');
}
function paintNear() {
  const on = nearing();
  $('nearon').hidden = near.on; $('nearin').hidden = !near.on;
  if (!near.on) return;
  put($('spot'), picking ? 'Cancel' : 'Tap the map'); put($('me'), finding ? 'Finding you…' : nearing() && near.gps ? 'Update my location' : 'Use my location'); $('me').disabled = finding;
  if (document.activeElement !== $('town')) $('town').value = near.label ? cap(near.label) : '';
  if (document.activeElement !== $('miles')) $('miles').value = near.miles;
  $('slide').value = near.miles; $('slide').setAttribute('aria-valuetext', near.miles + ' miles');
  put($('hint'), snag || (finding ? '' : !on ? 'Use your location, tap your spot on the map, or type a town.' : near.gps ? `Near ${nearest(towns, near.lat, near.lng)}${when(near.setAt) ? ', found ' + when(near.setAt) : ''}.` : ''));
  $('hint').hidden = !$('hint').textContent; $('crow').hidden = !on;
  if (!on) return put($('found'), '');
  const list = [...counties].sort((a, b) => away.get(a.fips) - away.get(b.fips)), n = list.filter(c => within(c.fips)), left = n.filter(c => !been(c.fips)).length, m = near.miles === 1 ? '1 mile' : near.miles + ' miles';
  put($('found'), n.length ? `${n.length === 1 ? '1 courthouse' : n.length + ' courthouses'} within ${m} of ${near.label}${!ready ? '' : left === n.length ? ', none visited yet' : left ? `, ${left} not visited` : n.length === 1 ? ', already visited' : ', all visited'}.`
    : `No courthouses within ${m} of ${near.label}. The closest is ${list[0].county} County, ${far(away.get(list[0].fips)).toLowerCase()} away.`);
}

/* ---------- drawing it all ---------- */
const openRow = f => open(f, 'list');
const put = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const line = (n, text, ...pairs) => {   // text, then any number of button id, label
  const want = text + pairs.join(); if (n.dataset.s === want) return; n.dataset.s = want; n.textContent = text;
  for (let i = 0; i < pairs.length; i += 2) { const b = document.createElement('button'); b.id = pairs[i]; b.textContent = pairs[i + 1]; n.append(' ', b); }
};

function paint() {
  if (!counties.length) return;
  const nr = nearing(), places = [];
  paintNear();
  for (const c of counties) {
    const f = c.fips, v = now(f), who = palsAt(f), tone = v ? ' lit' : who.length ? ' pal' : '';
    shapes.get(f).setAttribute('class', 'co' + tone + (drawn() && !within(f) ? ' far' : ''));
    dots.get(f).setAttribute('class', 'dot' + tone);
    labels.get(f).setAttribute('class', tone.trim());
    places.push({id: f, county: c.county, seat: c.seat, visit: v, friends: who.map(p => p.name), been: been(f), miles: nr ? away.get(f) : null});
  }
  showList({places, within: nr ? near.miles : null, ready, onOpen: openRow});

  const mine = counties.reduce((t, c) => t + saved.has(c.fips), 0), n = counties.reduce((t, c) => t + been(c.fips), 0), loose = notKept(saved, lastBackup);
  paintFriends(mine);
  const c = $('count'); if (c.dataset.n !== String(ready ? n : '')) { c.dataset.n = ready ? n : ''; c.firstChild.data = (ready ? n : '–') + ' '; }
  if (picking) line($('note'), 'Tap the map where you are.', 'nopick', 'Cancel');
  else if (trouble) line($('note'), trouble);
  else if (!ready) line($('note'), 'Loading your visits…');
  else if (update) line($('note'), 'A new version is ready.', 'fresh', 'Reload');
  else if (loose >= 5) line($('note'), `${loose} visits aren't backed up.`, 'backup', 'Back up');
  else line($('note'), n === 88 ? (together() ? 'Together you have visited every one.' : 'You have visited every one.') : n ? `${88 - n} to go.` : "Tap a county once you've seen its courthouse.");

  $('zip').disabled = $('csv').disabled = !saved.size; $('old').disabled = $('pal').disabled = !ready;
  put($('kept'), !saved.size ? '' : !lastBackup ? 'No backup yet.' : `Last backup ${when(lastBackup)}.` + (loose ? ` ${loose === 1 ? '1 visit has' : loose + ' visits have'} changed since.` : ' Nothing has changed since.'));
  $('card').hidden = !sel; document.body.classList.toggle('open', !!sel);
  pick.setAttribute('d', sel ? shapes.get(sel).getAttribute('d') : '');
  if (!sel) return;
  const c1 = by.get(sel), my = now(sel), on = !!my, v = $('date').value;
  paintPals();
  put($('who'), c1.main.name); put($('where'), `${c1.main.street}, ${c1.main.city}`); put($('fact'), about(c1.main) + (nr ? ` ${far(away.get(sel))} from ${near.label}.` : '')); $('go').href = route(app, c1.main);
  const two = c1.also && c1.also[0], two2 = now(sel + '-2'), on2 = !!two2;
  $('also').hidden = !two;
  if (two) {
    put($('name2'), two.name); put($('where2'), `${two.street}, ${two.city}`); put($('fact2'), about(two)); $('go2').href = route(app, two);
    $('seen').setAttribute('aria-pressed', String(on2)); $('seen').disabled = !ready;
    put($('seen'), on2 ? 'Seen ' + nice(two2.d) : 'Mark this one seen');
  }
  $('date').max = today(); $('mark').hidden = on; $('drop').hidden = !on; $('mark').disabled = $('date').disabled = $('drop').disabled = !ready;
  $('more').hidden = !on; $('notes').disabled = !ready;
  if (on) { if (!typing && !trouble && document.activeElement !== $('notes') && $('notes').value !== my.n) { $('notes').value = my.n; grow(); } paintPics(my); }
  if (!ready) line($('say'), trouble || 'Loading your visits…');
  else if (ask) line($('say'), `Remove this visit and delete its ${my && my.p.length === 1 ? 'photo' : (my ? my.p.length : 0) + ' photos'} for good?`, 'yes', 'Remove', 'no', 'Keep');
  else if (edited && !okDate(v)) line($('say'), v ? "Pick a date that isn't in the future." : 'Pick a date.');
  else if (trouble) line($('say'), trouble);
  else if (undo) line($('say'), 'Visit removed.', 'back', 'Undo');
  else line($('say'), on ? 'Saved.' : '');
}

/* ---------- start ---------- */
showList({places: [], within: null, ready: false, onOpen: openRow});   // the search box and tabs, before there is anything to list
let update = false;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('install').hidden = standalone || !/iPhone|iPad|iPod/.test(navigator.userAgent);
const get = u => fetch(u).then(r => { if (!r.ok) throw 0; return r.json(); });
try {
  const [list, sites, places] = await Promise.all([get('counties.json'), get('courthouses.json'), get('towns.json').catch(() => [])]);
  const site = new Map(sites.map(s => [s.fips, s]));
  counties = list.map(c => ({...c, ...site.get(c.fips)})); by = new Map(counties.map(c => [c.fips, c])); towns = places;
  build(); place(); paint();
  try { await load(); ready = true; } catch { trouble = "This phone won't let the app save visits. Close it, open it again, and check that storage isn't full."; }
  measure(); fit(); paint(); follow();
} catch { $('note').textContent = "The map didn't load. Check your signal and open the app again."; }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
store.clearPhoneCheck();
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { update = true; paint(); } });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}
