// The colors of friends on the map. County names are written on them, so they have to stay
// readable.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {COLORS} from '../../app/friends/friends.ts';
import {COLOR_NAMES} from '../../app/friends/friendsView.ts';
const page = fs.readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
const pair = (name, before) =>
  page.match(new RegExp(`${before}${name}[^;}]*?light-dark\\((#\\w{6}),(#\\w{6})\\)`))?.slice(1);
const light = hex => {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
const ink = page.match(/#names \.lit[^{]*\{fill:(#\w{6})\}/)[1];

test('every friend color, and the gray for several, has a style, a name and room for dark letters', () => {
  assert.deepEqual(Object.keys(COLOR_NAMES), COLORS);
  for (const color of [...COLORS, 'several']) {
    const both = pair(color, '\\.');
    assert.ok(both, `${color} has a color for light and one for dark`);
    for (const c of both) assert.ok(contrast(c, ink) >= 4.5, `${color} ${c}: ${contrast(c, ink)}`);
  }
});
test('no two of them are the same', () => {
  const all = [...COLORS, 'several'].map(c => pair(c, '\\.').join());
  assert.equal(new Set(all).size, all.length);
});
