// Rules about how the code is put together, so they don't depend on anyone remembering them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const app = new URL('../../app/', import.meta.url);
// The code as these rules read it: without comments, and with every import on one line, however it
// is laid out. Files go by their name, whatever folder they are in, because no two have the same
const oneLine = names => names.replace(/\s+/g, ' ').replace('{ ', '{').replace(/,? \}/, '}');
const plain = text =>
  text
    .replace(/\/\/.*$/gm, '')
    .replace(/^(?:import|export) [^;'"=]*? from /gm, oneLine)
    .replace(/ from '\.[./\w]*\//g, " from './");
const paths = fs
  .readdirSync(app, {recursive: true})
  .filter(f => /\.(js|tsx?)$/.test(f))
  .map(f => f.replaceAll('\\', '/'))
  .sort((a, b) => (path.basename(a) < path.basename(b) ? -1 : 1));
const code = Object.fromEntries(
  paths.map(f => [path.basename(f), plain(fs.readFileSync(new URL(f, app), 'utf8'))]),
);
// The app's rules, one job to a file, and the other files each may lean on. A new one here is a new
// job, not more work for an old one.
const RULES = {
  'dates.ts': [],
  'directions.ts': ['types'],
  'visits.ts': ['dates', 'ids', 'types'],
  'distance.ts': ['dates', 'ohio', 'types'],
  // how a backup is read. Only the formats know what one looks like, and only the list knows them
  'backup.ts': ['backupKinds', 'dates', 'drives', 'ids', 'savedTrips', 'types', 'visits', 'zip'],
  'backupKinds.ts': ['backupFormat1', 'backupFormat2', 'backupFormat3', 'backupFormat4', 'types'],
  'backupFormat1.ts': ['backupFormat2', 'types'],
  'backupFormat2.ts': ['backupFormat3', 'types'],
  'backupFormat3.ts': ['backupFormat4', 'types'],
  'backupFormat4.ts': ['directions', 'lists', 'types'],
  // what of a trip is private, and stays out of a backup
  'tripBackup.ts': ['backupKinds', 'distance', 'ohio', 'roadLine', 'route', 'types'],
  'restore.ts': ['backup', 'ids', 'names', 'types'],
  'spreadsheet.ts': ['directions', 'lists', 'types'],
  'names.ts': [],
  'friends.ts': ['backup', 'ids', 'names', 'types', 'visits'],
  // Finding a route: a request goes in and a route comes out. The finder knows no form, no shared
  // data and no screen, and only the type of the service that it asks
  'routeFinder.ts': ['chooseStops', 'route', 'routeService', 'types'],
  'route.ts': ['places', 'types'],
  'chooseStops.ts': ['bestOrder', 'distance', 'mostStops', 'places', 'roadLine', 'route', 'types'],
  'bestOrder.ts': [],
  'mostStops.ts': ['bestOrder'],
  'checkIn.ts': ['distance', 'ids', 'types'],
  // worked out from the visits every time, so nothing of it is saved
  'numbers.ts': ['drives', 'entries', 'lists', 'types'],
  'badges.ts': ['entries', 'lists', 'numbers', 'types'],
  // the miles of each day, which are saved
  'drives.ts': ['dates', 'ids', 'trips', 'types'],
  'sites.ts': ['ids', 'types'],
  'roadLine.ts': ['types'],
  // the form that a request can come from, and what the phone kept
  'routeForm.ts': ['chooseStops', 'distance', 'keptRoads', 'places', 'route', 'types'],
  'keptRoads.ts': ['distance', 'route', 'types'],
  'trips.ts': ['distance', 'ids', 'keptRoads', 'lists', 'types'],
  'savedTrips.ts': ['dates', 'ids', 'names', 'places', 'trips', 'types'],
  'lists.ts': ['entries', 'types'],
  'savedSettings.ts': [
    'dates',
    'directions',
    'distance',
    'ids',
    'lists',
    'route',
    'routeForm',
    'trips',
    'types',
  ],
};
// The folders of the app, highest first. A file may use the ones in its own folder and in those
// below it. So two folders never lean on each other, and each can be read without those above it.
const FOLDERS = [
  '.', // what a phone starts with
  'screens',
  'card',
  'numbers',
  'state',
  'list',
  'friends',
  'backup',
  'trips',
  'near',
  'routing',
  'map',
  'updates',
  'places',
  'ui',
  'shared',
];
// the shared data, and every file of what can change in it
const STATE = Object.keys(code).filter(f => /^(state|core|change[A-Z]\w+)\.ts$/.test(f));
const lineOf = (f, from) => code[f].match(new RegExp(`^import .*'\\./${from}\\.tsx?'.*$`, 'm'))[0];
const using = pattern => Object.keys(code).filter(f => pattern.test(code[f]));

test('every file is in a folder, except the three that a phone starts with', () => {
  assert.deepEqual(
    fs
      .readdirSync(app, {withFileTypes: true})
      .filter(f => f.isFile())
      .map(f => f.name)
      .sort(),
    ['index.html', 'main.js', 'sw.js'],
  );
  // the rules below go by a file's name alone
  assert.equal(Object.keys(code).length, paths.length, 'two files have the same name');
});
test('a folder only uses the ones below it, counting types too', () => {
  const folders = [...new Set(paths.map(f => path.dirname(f)))];
  assert.deepEqual(
    folders.toSorted(),
    FOLDERS.toSorted(),
    'a new folder needs its place in FOLDERS',
  );
  const up = paths.flatMap(f => {
    const from = path.dirname(f);
    const text = fs.readFileSync(new URL(f, app), 'utf8');
    return [...text.matchAll(/\bfrom '(\.[^']+)'/g)]
      .map(([, to]) => path.join(from, to))
      .filter(to => FOLDERS.indexOf(path.dirname(to)) < FOLDERS.indexOf(from))
      .map(to => `${f} uses ${to}`);
  });
  assert.deepEqual(up, []);
});
test('these rules read an import the same way, on one line or on several', () => {
  const lines =
    "import {\n  photo, // to show\n  settled,\n  type Pictures,\n} from './store.ts';\nimport * as phone from './store.ts';\n";
  assert.equal(
    plain(lines),
    "import {photo, settled, type Pictures} from './store.ts';\nimport * as phone from './store.ts';\n",
  );
  assert.equal(plain(plain(lines)), plain(lines));
  // and from any folder
  assert.equal(plain("import {a} from '../state/store.ts';"), "import {a} from './store.ts';");
  assert.equal(
    plain("import {a} from '../../app/state/store.ts';"),
    "import {a} from './store.ts';",
  );
});
test('only the shared data saves, so no screen can change what is kept behind the others', () => {
  // state.ts hands the phone's storage to the files of what can change, and those to nobody
  for (const f of STATE.filter(f => f !== 'state.ts')) {
    if (using(/from '\.\/store\.ts'/).includes(f))
      assert.match(lineOf(f, 'store'), /^import type /);
    const makes = code[f].match(/^export function (\w+)\(/m)[1];
    assert.deepEqual(using(new RegExp(`(?<!function )\\b${makes}\\(`)), ['state.ts'], f);
  }
  // the others may read a photo, or wait for a save
  for (const f of using(/^import (?!type ).*from '\.\/store\.ts'/m).filter(f => f !== 'state.ts'))
    assert.match(
      code[f],
      /import \{(?:(?:photo|settled|clearPhoneCheck)(?:, )?)+\} from '\.\/store\.ts'/,
      f,
    );
  assert.doesNotMatch(Object.values(code).join(), /import\('/, 'nothing is imported on the side');
});
test('the shared data has a file for each subject, and none of them does it all', () => {
  assert.ok(STATE.length >= 10, 'state.ts puts them together');
  for (const f of STATE)
    assert.ok(code[f].split('\n').length < 200, `${f} is long, so it may have a second subject`);
  // what can change in one subject never changes another behind its back
  for (const f of STATE.filter(f => f.startsWith('change')))
    assert.doesNotMatch(code[f], /from '\.\/(state|change\w+)\.ts'/, f);
});
test('only store.ts talks to the database', () => {
  assert.deepEqual(using(/\bindexedDB\b/), ['store.ts']);
});
test('React starts in one place', () => {
  assert.deepEqual(using(/\bcreateRoot\(/), ['screens.tsx']);
  assert.equal(code['screens.tsx'].match(/\.render\(/g).length, 1, 'one drawing for every part');
});
test('the rules and the shared data know nothing about the screen', () => {
  for (const f of [
    ...Object.keys(RULES),
    'troubleView.ts',
    'ids.ts',
    'ohio.ts',
    'places.ts',
    'entries.ts',
    'listView.ts',
    'listsView.ts',
    'friendsView.ts',
    'backupView.ts',
    'askView.ts',
    'cardView.ts',
    'nearView.ts',
    'routeView.ts',
    'choicesView.ts',
    'tripView.ts',
    'savedTripsView.ts',
    'search.ts',
    'showing.ts',
    'mapView.ts',
    'mapItems.ts',
    'mapLook.ts',
    'headerView.ts',
    'numbersView.ts',
    'drivesView.ts',
    'badgeSigns.ts',
    'location.ts',
    'routeService.ts',
    'findTrip.ts',
    'findNew.ts',
    'redoTrip.ts',
    'lookout.ts',
    'checkInView.ts',
    'note.ts',
    ...STATE,
    'store.ts',
    'updates.ts',
    'updateView.ts',
  ]) {
    assert.ok(code[f], `${f} is missing`);
    assert.doesNotMatch(code[f], /\bdocument\b|from 'react/, f);
  }
});
test('React draws the whole screen: the page only holds the styles and a place to start', () => {
  const page = fs.readFileSync(new URL('index.html', app), 'utf8');
  const body = page.slice(page.indexOf('<body>'));
  assert.deepEqual(
    [...body.matchAll(/ id="([^"]+)"/g)].map(m => m[1]),
    ['screen'],
  );
  assert.doesNotMatch(body, /<style|<svg|<button|<input/);
});
test('nothing changes the screen behind React', () => {
  const by =
    /\.(innerHTML|textContent|innerText|className) ?=[^=]|\.(append|appendChild|insertBefore|replaceChildren|setAttribute|toggleAttribute)\(|createElementNS/;
  assert.deepEqual(using(by), []);
  assert.doesNotMatch(code['main.js'], /getElementById|querySelector|createElement|\bpaint\b/);
});
test('main.js only starts things', () => {
  assert.ok(code['main.js'].split('\n').filter(l => l.trim()).length < 50);
});
test('only location.ts asks the phone where it is', () => {
  assert.deepEqual(using(/geolocation/), ['location.ts']);
});
test('only routeService.ts knows the route service, and it is asked when a button for it is tapped', () => {
  assert.deepEqual(using(/geometries=geojson|router\.project-osrm/), ['routeService.ts']);
  // the others may only know its type, so tests can put another one in its place
  assert.deepEqual(
    using(/from '\.\/routeService\.ts'/).filter(
      f => !/import type/.test(lineOf(f, 'routeService')),
    ),
    ['screenActions.ts'],
  );
  assert.deepEqual(using(/(?<!function )\brouteFinder\(/), ['screenActions.ts']);
  assert.deepEqual(
    using(/\bfindTrip\(/).filter(f => f !== 'findTrip.ts'),
    ['screenActions.ts'],
  );
  assert.deepEqual(
    using(/\bredoTrip\(/).filter(f => f !== 'redoTrip.ts'),
    ['screenActions.ts'],
  );
  assert.equal(code['CustomTrip.tsx'].match(/actions\.find\(/g).length, 1);
  assert.deepEqual(using(/actions\.recalculate\(/), ['SavedTrips.tsx']);
  assert.doesNotMatch(code['SavedTrips.tsx'], /useEffect/);
  assert.doesNotMatch(code['CustomTrip.tsx'], /useEffect/, 'nothing is asked by itself');
});
test('a route is made in one place, and turned into a trip where one is asked for', () => {
  assert.deepEqual(using(/(?<!function )\bmakeRoute\(/), ['routeFinder.ts']);
  // of the form, of a saved trip, and through new courthouses
  assert.deepEqual(using(/(?<!function )\btripFrom\(/).sort(), [
    'findNew.ts',
    'findTrip.ts',
    'redoTrip.ts',
  ]);
});
test('the screens are wired up in one file, and each one is laid out in a file of its own', () => {
  // screens.tsx has the parts that are on every screen, and picks which one is on
  assert.deepEqual(using(/<(StartScreen|MainScreen|TripScreens)\b/), ['screens.tsx']);
  assert.deepEqual(using(/<(Menu|Tally|Goal)\b/), ['MainScreen.tsx']);
  assert.deepEqual(using(/\bflushSync\(/).sort(), ['screenActions.ts', 'screens.tsx']);
  assert.deepEqual(using(/\buseSyncExternalStore\b/), ['useShared.ts']);
});
test('one box to type a town in, and one slider for how far', () => {
  assert.deepEqual(using(/<TownBox\b/).sort(), ['CustomTrip.tsx', 'NearMe.tsx']);
  assert.deepEqual(using(/<HowFar\b/).sort(), ['CustomTrip.tsx', 'NearMe.tsx']);
  assert.deepEqual(using(/\bfindTowns\(/).sort(), ['TownBox.tsx', 'distance.ts']);
});
test('the rules and storage are TypeScript: only the two files that start things are plain JavaScript', () => {
  assert.deepEqual(
    Object.keys(code).filter(f => f.endsWith('.js')),
    ['main.js', 'sw.js'],
  );
});
test('only ids.ts knows what an ID looks like, and nothing else turns plain text into one', () => {
  assert.deepEqual(using(/'-2'|`[^`]*-2`|'[upf]-'|\^[ut]-|\[\\w-\]/), ['ids.ts']);
  assert.deepEqual(using(/\bas (string as )?(CountyCode|PlaceId|FriendId|TripId)\b/), ['ids.ts']);
});
test('what is kept has its own file, so the rules and storage never lean on a file about the screen', () => {
  for (const f of [...Object.keys(RULES), 'ids.ts', 'types.ts', 'store.ts', 'zip.ts', 'ohio.ts']) {
    assert.ok(code[f], `${f} is missing`);
    assert.doesNotMatch(code[f], /from '\.\/(\w*View|state|actions|screens)\.tsx?'/, f);
  }
});
test('a list is described in one place, and nothing else names one', () => {
  // what is only about courthouses asks entries.ts which list that is
  assert.deepEqual(using(/['"`](courthouse|presidential)['"`]|presidential\.json/), [
    'entries.ts',
    'sw.js',
  ]);
  assert.deepEqual(using(/\bCOURTHOUSES\b/).sort(), [
    'NumbersPanel.tsx',
    'badges.ts',
    'entries.ts',
    'numbers.ts',
    'screens.tsx',
  ]);
  assert.deepEqual(using(/['"`]everything['"`]/), ['lists.ts']);
});
test('the size and the edges of Ohio are written down once', () => {
  assert.deepEqual(
    using(/\b88\b/).filter(f => f !== 'changes.ts'),
    ['ohio.ts'],
  );
  assert.deepEqual(using(/-90\b.*-75\b/), ['ohio.ts']);
});
test('how long a note can be is written down once, for the card and for whatever reads one', () => {
  assert.deepEqual(
    using(/\b5_?000\b/).filter(f => f !== 'changes.ts'),
    ['visits.ts'],
  );
  assert.match(code['Card.tsx'], /maxLength=\{NOTE_LENGTH\}/);
});
test('the list, the map and the card only ask the search, so they never know which kind it is', () => {
  // the ids are names on the page, and the tests of the whole app go by them
  for (const f of [
    'search.ts',
    'listView.ts',
    'List.tsx',
    'OhioMap.tsx',
    'MapBase.tsx',
    'CountyLayer.tsx',
    'LineLayer.tsx',
    'PlaceLayer.tsx',
    'NameLayer.tsx',
    'mapItems.ts',
    'mapLook.ts',
    'mapView.ts',
    'cardView.ts',
    'Card.tsx',
    'places.ts',
  ])
    assert.doesNotMatch(
      code[f]?.replace(/\/\*[^]*?\*\//g, '').replace(/ id="[^"]*"/g, '') ?? 'trip',
      /\bnear(?!est)|Near(?!est)|(?<!s)trip/i, // stripes are fine
      f,
    );
});
const leansOn = f => [...(code[f] ?? '').matchAll(/from '\.\/(\w+)\.tsx?'/g)].map(m => m[1]);
test('the map itself knows position, zoom and taps, and no counties or places', () => {
  assert.ok(code['MapBase.tsx'], 'MapBase.tsx is missing');
  assert.deepEqual(
    leansOn('MapBase.tsx').filter(x => !['mapView', 'useFingers'].includes(x)),
    [],
  );
  assert.doesNotMatch(code['MapBase.tsx'], /count(y|ies)|place|courthouse|ohio/i);
});
test('each layer of the map has a list of its own, and none of them pairs two lists by position', () => {
  for (const f of ['CountyLayer.tsx', 'LineLayer.tsx', 'PlaceLayer.tsx', 'NameLayer.tsx']) {
    assert.ok(code[f], `${f} is missing`);
    assert.deepEqual(
      leansOn(f).filter(x => !['mapItems', 'mapLook', 'mapView'].includes(x)),
      [],
      f,
    );
    assert.doesNotMatch(code[f], /\[i\]/, f);
  }
  // only the map puts them together, and the start screen has two small ones to look at
  assert.deepEqual(using(/<(Counties|Dots|Stops|Names|FriendCounts)\b[^>]*items=/), [
    'OhioMap.tsx',
    'StartScreen.tsx',
  ]);
});
test('a look on the map is worked out in one place, from who has been', () => {
  assert.deepEqual(using(/'(lit|pal|both)[ ']|`(pal|both) /), ['listView.ts', 'mapLook.ts']);
});
test('each kind of search is chosen in one place, and has its panel in one place', () => {
  assert.deepEqual(using(/\b(nearSearch|routeSearch|tripSearch)\(/).sort(), [
    'nearView.ts',
    'routeView.ts',
    'showing.ts',
    'tripView.ts',
  ]);
  assert.deepEqual(using(/<NearMe\b/), ['MainScreen.tsx']);
  assert.deepEqual(using(/<(CustomTrip|TripList|OneTrip|PickTrip)\b/), ['TripScreens.tsx']);
  assert.doesNotMatch(
    code['showing.ts'],
    /default:/,
    'so TypeScript finds a kind that was forgotten',
  );
});
test('each file of rules has one job, and leans only on what that job needs', () => {
  assert.equal(code['logic.ts'], undefined, 'it did six jobs');
  for (const [f, may] of Object.entries(RULES)) {
    assert.ok(code[f], `${f} is missing`);
    assert.deepEqual(
      [...code[f].matchAll(/from '\.\/(\w+)\.tsx?'/g)].map(m => m[1]).filter(x => !may.includes(x)),
      [],
      f,
    );
  }
});
test('what people are told is worded in the View files, not where things are kept or saved', () => {
  for (const f of [
    ...STATE,
    'store.ts',
    'location.ts',
    'routeService.ts',
    'findTrip.ts',
    'findNew.ts',
    'redoTrip.ts',
    'lookout.ts',
    'updates.ts',
    ...Object.keys(RULES),
  ])
    assert.deepEqual(
      (code[f] ?? '').match(
        /"[A-Z][^"\n]* [^"\n]*\."|'[A-Z][^'\n]* [^'\n]*\.'|`[A-Z][^`\n]* [^`\n]*\.`/g,
      ) ?? [],
      [],
      f,
    );
});
test('the shared data answers with what happened, and the screens ask a View file for the words', () => {
  // nearOf is a rule about near me
  for (const f of STATE)
    for (const [, view] of code[f].matchAll(/from '\.\/(\w+View)\.ts'/g))
      assert.match(lineOf(f, view), /^import \{nearOf\} from '\.\/nearView\.ts'/, f);
  assert.deepEqual(using(/\bisFull\(/).sort(), ['core.ts', 'store.ts']);
});
test('no screen file words an answer itself: it asks a View file, however short the answer is', () => {
  const said = (f, end) => {
    const text = code[f].replace(/ aria-label=\{`[^`]*`\}/g, ''); // a name for something on the screen
    return (
      text.match(
        new RegExp(`"[A-Z][^"\\n]*${end}"|'[A-Z][^'\\n]*${end}'|\`[A-Z][^\`\\n]*${end}\``, 'g'),
      ) ?? []
    );
  };
  for (const f of Object.keys(code).filter(f => f.endsWith('.tsx')))
    assert.deepEqual(said(f, '\\.'), [], f);
  for (const f of ['Backup.tsx', 'Friends.tsx']) assert.deepEqual(said(f, '…'), [], f);
  assert.doesNotMatch(code['Backup.tsx'], /Whose is it/);
});
test('one function reads a visit, wherever it comes from, and one writes it down', () => {
  assert.deepEqual(using(/\bisPhotoId\)/), ['visits.ts'], 'checks what a visit says');
  assert.deepEqual(using(/\bvisitRow\(/), ['store.ts']);
  assert.deepEqual(using(/\bphotoIds: \[\]/), [], 'nothing else makes one up');
});
test('no file leans on one that leans back on it, counting types too', () => {
  const uses = Object.fromEntries(
    Object.keys(code).map(f => [
      f,
      [...code[f].matchAll(/^import .*? from '\.\/([\w.]+)'/gm)].map(m => m[1]),
    ]),
  );
  const circles = new Set();
  const follow = (f, path) => {
    const i = path.indexOf(f);
    if (i >= 0) circles.add(path.slice(i).sort().join(' + '));
    else for (const next of uses[f] ?? []) follow(next, [...path, f]);
  };
  for (const f of Object.keys(uses)) follow(f, []);
  assert.deepEqual([...circles], []);
});
test('a View file only words things: finding the friend a file belongs to is a rule', async () => {
  const rules = {
    ...(await import('../../app/friends/friends.ts')),
    ...(await import('../../app/shared/names.ts')),
  };
  for (const name of ['named', 'whose', 'replacedBy'])
    assert.equal(typeof rules[name], 'function', name);
});
test('one name means one thing: no two files export the same one', () => {
  const where = {};
  for (const f of Object.keys(code))
    for (const [, name] of code[f].matchAll(/^export (?:async )?(?:const|function|type) (\w+)/gm))
      (where[name] ??= []).push(f);
  assert.ok(Object.keys(where).length > 100);
  assert.deepEqual(
    Object.entries(where).filter(([, files]) => files.length > 1),
    [],
  );
});
test('no two parts of the screen have the same id, because one would get the styles of the other', () => {
  const where = {};
  for (const f of Object.keys(code).filter(f => f.endsWith('.tsx')))
    for (const [, id] of code[f].matchAll(/\sid="([\w-]+)"/g)) (where[id] ??= new Set()).add(f);
  assert.ok(Object.keys(where).length > 50);
  // in one file it is either one or the other
  const twice = Object.entries(where).flatMap(([id, files]) =>
    files.size > 1 ? [[id, [...files]]] : [],
  );
  // the empty map is there until the counties have loaded, and then the real one takes its place
  assert.deepEqual(twice, [['map', ['MapAndList.tsx', 'MapBase.tsx']]]);
});
test('one place opens a backup file, for Restore and Merge alike', () => {
  assert.deepEqual(using(/\breadBackup\(/).sort(), ['PickBackup.tsx', 'backup.ts']);
  assert.deepEqual(using(/accept="\.zip/), ['PickBackup.tsx']);
  assert.deepEqual(using(/<PickBackup\b/).sort(), ['Backup.tsx', 'Friends.tsx']);
});
test('your numbers and the badges are never saved, and one file draws a badge for both places', () => {
  for (const f of [...STATE, 'store.ts', 'savedSettings.ts', 'backup.ts', 'files.ts'])
    assert.doesNotMatch(code[f], /from '\.\/(numbers|badges)\.ts'/, f);
  assert.deepEqual(using(/<BadgeRow\b/).sort(), ['Card.tsx', 'NumbersPanel.tsx']);
  assert.deepEqual(using(/<NumbersPanel\b/), ['MainScreen.tsx']);
  assert.deepEqual(using(/(?<!function )\bbadgePicture\(/), ['BadgeRow.tsx']);
});
test('one menu of maps apps, and one list of what is in it', () => {
  assert.deepEqual(
    using(/Apple Maps|Google Maps|\bWaze\b/).filter(f => f !== 'changes.ts'),
    ['directions.ts'],
  );
  assert.deepEqual(using(/<MapsMenu\b/).sort(), ['Card.tsx', 'Settings.tsx']);
});
test('whatever covers the page is a box the keyboard cannot leave, made in one place', () => {
  assert.deepEqual(using(/role="dialog"|aria-modal/), []);
  assert.deepEqual(using(/\.showModal\(/).sort(), ['Box.tsx', 'Menu.tsx']);
  assert.deepEqual(using(/<Box\b/).sort(), [
    'Ask.tsx',
    'NumbersPanel.tsx',
    'PhotoViews.tsx',
    'WhatsNew.tsx',
    'WhichPlace.tsx',
  ]);
  // and each row with an × at the top is the same one
  assert.deepEqual(using(/<Bar\b/).sort(), [
    'Card.tsx',
    'Menu.tsx',
    'NumbersPanel.tsx',
    'TripScreens.tsx',
    'WhatsNew.tsx',
  ]);
  assert.deepEqual(using(/className="bar"/), ['Bar.tsx']);
});
test('the card shows photos, but how they are shown and opened has a file of its own', () => {
  assert.deepEqual(
    using(/\busePicture\(/).filter(f => f !== 'photos.ts'),
    ['PhotoViews.tsx'],
  );
  assert.doesNotMatch(code['Card.tsx'], /<img|type="file"/);
});
test('one place waits for the phone to say where it is, for near me and trips alike', () => {
  // one question at a time, for whoever asks. The screens wait for it in one way, and the lookout
  // for the offer to check in in another, because that is nobody's tap
  assert.deepEqual(using(/\bfindMe\(/), ['location.ts']);
  assert.deepEqual(using(/(?<!\.)\bwhereAmI\b/).sort(), [
    'location.ts',
    'lookout.ts',
    'screenActions.ts',
    'useLocate.ts',
  ]);
  assert.deepEqual(using(/(?<!function )\blookout\(/), ['screenActions.ts']);
  assert.deepEqual(using(/\buseComingBack\(/).sort(), [
    'NearMe.tsx',
    'screens.tsx',
    'useComingBack.ts',
  ]);
  assert.deepEqual(
    using(/\buseLocate[<(]/)
      .filter(f => f !== 'useLocate.ts')
      .sort(),
    ['CustomTrip.tsx', 'NearMe.tsx', 'OneTrip.tsx'],
  );
  assert.deepEqual(using(/didn't allow it|long way from Ohio/), ['locationView.ts']);
});
test('saved settings are checked in one place, which has their starting values too', () => {
  for (const f of [...STATE, 'store.ts'])
    assert.doesNotMatch(code[f], /userAgent|'mine'|isStamp|isOwnerId/, f);
  assert.deepEqual(using(/\breadSettings\(/).sort(), ['savedSettings.ts', 'state.ts']);
});
test('one file looks for a new version, and listens before anything loads', () => {
  assert.deepEqual(using(/serviceWorker/), ['updates.ts']);
  const main = code['main.js'];
  assert.ok(
    main.indexOf('updates.listen(') > 0 &&
      main.indexOf('updates.listen(') < main.indexOf('await start()'),
  );
  assert.deepEqual(
    using(/A new version is ready/).filter(f => f !== 'changes.ts'),
    ['updateView.ts'],
  );
});
test('one form asks for a name, for a friend and a saved trip alike', () => {
  // the other form is for the miles of a day
  assert.deepEqual(using(/<form\b/).sort(), ['Miles.tsx', 'NameForm.tsx']);
  assert.deepEqual(using(/<NameForm\b/).sort(), ['Friends.tsx', 'SavedTrips.tsx']);
  assert.deepEqual(using(/export const (tidyName|named)\b/), ['names.ts']);
});
