// Rules about how the code is put together, so they don't depend on anyone remembering them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app = new URL('../../app/', import.meta.url), code = Object.fromEntries(fs.readdirSync(app).filter(f => /\.(js|tsx?)$/.test(f)).map(f => [f, fs.readFileSync(new URL(f, app), 'utf8').replace(/\/\/.*$/gm, '')]));
const using = pattern => Object.keys(code).filter(f => pattern.test(code[f]));

test('only state.ts saves, so no screen can change what is kept behind the others', () => {   // the others may read a photo, or wait for a save
  for (const f of using(/from '\.\/store\.js'/).filter(f => f !== 'state.ts')) assert.match(code[f], /import \{(?:(?:photo|settled|clearPhoneCheck)(?:, )?)+\} from '\.\/store\.js'/, f); assert.doesNotMatch(Object.values(code).join(), /import\('/, 'nothing is imported on the side');
});
test('only store.js talks to the database', () => { assert.deepEqual(using(/\bindexedDB\b/), ['store.js']); });
test('React starts in one place', () => { assert.deepEqual(using(/\bcreateRoot\(/), ['screens.tsx']); assert.equal(code['screens.tsx'].match(/\.render\(/g).length, 1, 'one drawing for every part'); });
test('the rules and the shared data know nothing about the screen', () => { for (const f of ['logic.js', 'places.ts', 'listView.ts', 'friendsView.ts', 'backupView.ts', 'cardView.ts', 'nearView.ts', 'location.ts', 'note.ts', 'state.ts', 'store.js']) { assert.ok(code[f], `${f} is missing`); assert.doesNotMatch(code[f], /\bdocument\b|from 'react/, f); } });
test('the card is drawn by React, not by the old script or the page', () => { const page = fs.readFileSync(new URL('index.html', app), 'utf8'); assert.doesNotMatch(page, /id="(card|who|notes|pics|pals|also|big|bin)"/); assert.doesNotMatch(code['main.js'], /'(notes|pics|pals|mark|drop|big|bin|file|date)'/); });
test('near me is drawn by React, not by the old script or the page', () => { const page = fs.readFileSync(new URL('index.html', app), 'utf8'); assert.doesNotMatch(page, /id="(nearon|nearin|town|hits|slide|miles|found|hint)"/); assert.doesNotMatch(code['main.js'], /'(nearon|nearin|town|hits|slide|miles|found|hint|me|spot)'|geolocation/); assert.deepEqual(using(/geolocation/), ['NearMe.tsx', 'location.ts']); });
