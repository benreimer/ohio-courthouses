// Rules about how the code is put together, so they don't depend on anyone remembering them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app = new URL('../../app/', import.meta.url), code = Object.fromEntries(fs.readdirSync(app).filter(f => /\.(js|tsx?)$/.test(f)).map(f => [f, fs.readFileSync(new URL(f, app), 'utf8').replace(/\/\/.*$/gm, '')]));
const using = pattern => Object.keys(code).filter(f => pattern.test(code[f]));

test('only state.ts saves, so no screen can change what is kept behind the others', () => { assert.deepEqual(using(/\b(saveVisit|applyRestore|saveFriend|removeFriend|setSetting)\b/).filter(f => f !== 'store.js' && f !== 'main.js'), ['state.ts']); assert.doesNotMatch(code['main.js'], /store\.(saveVisit|applyRestore|saveFriend|removeFriend|setSetting)\b/); });
test('only store.js talks to the database', () => { assert.deepEqual(using(/\bindexedDB\b/), ['store.js']); });
test('React starts in one place', () => { assert.deepEqual(using(/\bcreateRoot\(/), ['screens.tsx']); assert.equal(code['screens.tsx'].match(/\.render\(/g).length, 1, 'one drawing for every part'); });
test('the rules and the shared data know nothing about the screen', () => { for (const f of ['logic.js', 'places.ts', 'listView.ts', 'friendsView.ts', 'backupView.ts', 'cardView.ts', 'note.ts', 'state.ts', 'store.js']) { assert.ok(code[f], `${f} is missing`); assert.doesNotMatch(code[f], /\bdocument\b|from 'react/, f); } });
test('the card is drawn by React, not by the old script or the page', () => { const page = fs.readFileSync(new URL('index.html', app), 'utf8'); assert.doesNotMatch(page, /id="(card|who|notes|pics|pals|also|big|bin)"/); assert.doesNotMatch(code['main.js'], /'(notes|pics|pals|mark|drop|big|bin|file|date)'/); });
