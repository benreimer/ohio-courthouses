// The line at the top, and the count.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = () => import('../../app/headerView.ts');
test('the line at the top, the most pressing first', async () => {
  const {topLine} = await load();
  const say = o => {
    const {text, button} = topLine({
      picking: false,
      trouble: '',
      ready: true,
      update: false,
      loose: 0,
      seen: 3,
      all: 88,
      together: false,
      ...o,
    });
    return button ? `${text} | ${button.join(':')}` : text;
  };
  assert.equal(say({}), '85 to go.');
  assert.equal(say({seen: 0}), "Tap a county once you've seen its courthouse.");
  assert.equal(say({seen: 88}), 'You have visited every one.');
  assert.equal(say({seen: 88, together: true}), 'Together you have visited every one.');
  assert.equal(say({loose: 4}), '85 to go.');
  assert.equal(say({loose: 5}), "5 visits aren't backed up. | backup:Back up");
  assert.equal(say({loose: 9, update: true}), 'A new version is ready. | fresh:Reload');
  assert.equal(say({update: true, ready: false}), 'Loading your visits…');
  assert.equal(say({ready: false, trouble: 'No.'}), 'No.');
  assert.equal(
    say({picking: true, trouble: 'No.', loose: 9}),
    'Tap the map where you are. | nopick:Cancel',
  );
});
