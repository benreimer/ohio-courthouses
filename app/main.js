// Starts the app: the screen first, then the counties, then the visits on this phone.
import {showScreens} from './screens.tsx';
import {shared} from './state.ts';
import {note} from './note.ts';
import {clearPhoneCheck} from './store.js';

showScreens();
document.addEventListener('visibilitychange', () => { if (document.hidden) note.finish(); });   // the phone may not come back to this page
addEventListener('pagehide', () => { note.finish(); });

const get = async file => { const r = await fetch(file); if (!r.ok) throw new Error(file); return r.json(); };
async function start() {
  try {
    const [counties, sites, towns, trips] = await Promise.all([get('counties.json'), get('courthouses.json'), get('towns.json').catch(() => []), get('trips.json').catch(() => [])]), site = new Map(sites.map(s => [s.fips, s]));
    shared.setPlaces(counties.map(c => ({...c, ...site.get(c.fips)})), towns, trips);
  } catch { return shared.noPlaces(); }
  await shared.load();
}
await start();

navigator.storage?.persist?.().catch(() => {});   // ask the phone not to clear the visits when it runs low
clearPhoneCheck();
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) shared.updateReady(); });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}
