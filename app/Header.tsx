// The line and the count at the top, whose visits count, whose are shown, the key to the map's
// colors, and the reminder to add the app to the home screen.
import {useState} from 'react';
import {OHIO} from './ohio.ts';
import {keyOf, topLine, type Top, type TopLine} from './headerView.ts';
import {shortName} from './names.ts';
import type {HeaderActions, NoteActions, NumbersActions} from './actions.ts';
import type {Friend, State} from './types.ts';

// line: null when there is nothing to say. It is always there, so a screen reader says what appears
export function Note({
  line,
  actions,
}: {
  line: TopLine | null;
  actions: NoteActions & Partial<HeaderActions>;
}) {
  const press = {
    nopick: actions.stopPicking,
    checkin: actions.checkIn,
    fresh: actions.reload,
    backup: actions.openBackup,
  };
  return (
    <p id="note" role="status">
      {line?.text}
      {line?.button && (
        <>
          {' '}
          <button id={line.button[0]} onClick={press[line.button[0]]}>
            {line.button[1]}
          </button>
        </>
      )}
    </p>
  );
}
export function Tally({
  actions,
  openNumbers,
  ...top
}: Omit<Top, 'all'> & {actions: HeaderActions} & NumbersActions) {
  return (
    <div className="tally">
      <Note line={topLine({...top, all: OHIO.counties})} actions={actions} />
      <p id="count" aria-live="polite">
        <button title="Your numbers" disabled={!top.ready} onClick={openNumbers}>
          {top.ready ? top.seen : '–'} <small>of {OHIO.counties}</small>
          <svg viewBox="0 0 12 20" aria-hidden="true">
            <path d="M3 4l6 6-6 6" />
          </svg>
        </button>
      </p>
    </div>
  );
}
export function Goal({
  mine,
  together,
  shared,
  friends,
  showFriend,
  keys,
  onGoal,
  onShow,
}: {
  mine: number;
  together: number;
  shared: boolean; // friends' visits count too
  friends: Friend[];
  showFriend: State['showFriend'];
  keys: ReturnType<typeof keyOf>;
  onGoal: (goal: State['goal']) => void;
  onShow: (friend: State['showFriend']) => void;
}) {
  // only yours are shown, so there is nobody to count with and no color to explain
  const alone = showFriend === 'mine';
  const one = friends.length > 1 && friends.some(p => p.id === showFriend);
  const picked = alone || one ? showFriend : '';
  const show = (who: string) =>
    onShow(who === 'mine' ? who : (friends.find(p => p.id === who)?.id ?? ''));
  return (
    <div id="goal">
      {!alone && (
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
      )}
      <label>
        Show{' '}
        <select id="whose" value={picked} onChange={e => show(e.target.value)}>
          <option value="">Everyone</option>
          <option value="mine">Only mine</option>
          {friends.length > 1 &&
            friends.map(p => (
              <option key={p.id} value={p.id}>
                {shortName(p.name, 20)}
              </option>
            ))}
        </select>
      </label>
      {!alone && (
        <ul id="key" aria-label="Colors on the map">
          {keys.map(({look, text}, i) => (
            <li key={i}>
              <i className={look} />
              {text}
            </li>
          ))}
        </ul>
      )}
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
