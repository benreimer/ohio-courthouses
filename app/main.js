// Starts the app: the screen first, then the map and the places, then the visits on this phone.
import {showScreens} from './screens/screens.tsx';
import {ENTRIES} from './places/entries.ts';
import {sitesOf} from './places/sites.ts';
import {shared} from './state/state.ts';
import {note} from './state/note.ts';
import {clearPhoneCheck} from './state/store.ts';
import {updates} from './updates/updates.ts';

updates.listen(shared.updateReady);
showScreens();
// the phone may not come back to this page
document.addEventListener('visibilitychange', () => {
  if (document.hidden) note.finish();
  else updates.back();
});
addEventListener('pagehide', () => {
  note.finish();
});

const get = async file => {
  const r = await fetch(file);
  if (!r.ok) throw new Error(file);
  return r.json();
};
async function start() {
  try {
    const [counties, towns, trips, ...files] = await Promise.all([
      get('counties.json'),
      get('towns.json').catch(() => []),
      get('trips.json').catch(() => []),
      ...ENTRIES.map(e => get(e.file)),
    ]);
    const lists = ENTRIES.map(({id}, i) => ({id, rows: files[i]}));
    const sites = sitesOf(counties, lists);
    shared.setPlaces({counties, sites, towns, trips});
  } catch {
    return shared.noPlaces();
  }
  await shared.load();
}
await start();

// ask the phone not to clear the visits when it runs low
navigator.storage?.persist?.().catch(() => {});
clearPhoneCheck();
// last, so the first time the app is opened the page comes before the copy for no signal
updates.check();
