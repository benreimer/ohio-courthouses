// The line and the count at the top, whose visits count, and the reminder to
// add the app to the home screen.
import {useState} from 'react';
import {OHIO} from './ohio.ts';
import {topLine, type Top} from './headerView.ts';
import type {HeaderActions} from './actions.ts';

export function Tally({actions, ...top}: Omit<Top, 'all'> & {actions: HeaderActions}) {
  const {text, button} = topLine({...top, all: OHIO.counties});
  const press = {nopick: actions.stopPicking, fresh: actions.reload, backup: actions.openBackup};
  return (
    <div className="tally">
      <p id="note" role="status">
        {text}
        {button && (
          <>
            {' '}
            <button id={button[0]} onClick={press[button[0]]}>
              {button[1]}
            </button>
          </>
        )}
      </p>
      <p id="count" aria-live="polite">
        {top.ready ? top.seen : '–'} <small>of {OHIO.counties}</small>
      </p>
    </div>
  );
}
export function Goal({
  mine,
  together,
  shared,
  onGoal,
}: {
  mine: number;
  together: number;
  shared: boolean;
  onGoal: (goal: 'mine' | 'all') => void;
}) {
  // shared: friends' visits count too
  return (
    <div id="goal">
      <div role="group" aria-label="Which visits count">
        <button
          id="g-mine"
          aria-pressed={!shared}
          onClick={() => onGoal('mine')}
        >{`${mine} yours`}</button>
        <button
          id="g-all"
          aria-pressed={shared}
          onClick={() => onGoal('all')}
        >{`${together} together`}</button>
      </div>
      <span>
        <i />
        Friends only
      </span>
    </div>
  );
}
export function InstallHint() {
  // Safari and the home screen app don't share what they save
  const [needed] = useState(
    () =>
      /iPhone|iPad|iPod/.test(navigator.userAgent) &&
      !matchMedia('(display-mode: standalone)').matches &&
      !('standalone' in navigator && navigator.standalone === true),
  );
  return (
    needed && (
      <p id="install">
        <b>Add this to your home screen before you start.</b> Tap Share, then Add to Home Screen,
        and open it from the icon. Visits saved here in the browser won't show up in the app.
      </p>
    )
  );
}
