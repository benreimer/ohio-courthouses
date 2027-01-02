// The menu button at the top, and the sheet it opens: Trips, Your numbers, Backup, Friends and
// Settings.
import {useState, type MouseEvent} from 'react';
import {Backup, type BackupProps} from '../backup/Backup.tsx';
import {Bar} from '../ui/Bar.tsx';
import {Friends, useFriends, type FriendsProps} from '../friends/Friends.tsx';
import {Settings, type SettingsProps} from './Settings.tsx';
import {Safe} from '../ui/Safe.tsx';
import type {NumbersActions, PlanActions} from './actions.ts';
import type {Checked} from '../updates/updateView.ts';
export type MenuProps = BackupProps &
  FriendsProps &
  SettingsProps & {canPlan: boolean; actions: PlanActions} & NumbersActions;

const sheet = () => document.getElementById('menubox') as HTMLDialogElement;
export function openMenu(at?: string) {
  // at: the id of a button to go straight to
  if (!sheet().open) sheet().showModal();
  sheet().scrollTop = 0;
  ((at && document.getElementById(at)) || sheet()).focus();
}

export function Menu(props: MenuProps) {
  // held here, because a friend's file can be given to Backup or to Friends
  const flow = useFriends(props);
  const [news, setNews] = useState(false);
  const [checked, setChecked] = useState<Checked>(null);
  const closed = () => {
    flow.reset();
    setNews(false);
    setChecked(null);
  };
  // a tap on the dimmed page
  const outside = (e: MouseEvent) => {
    if (e.target === sheet()) sheet().close();
  };
  return (
    <>
      <button id="menuon" aria-label="Menu" aria-haspopup="dialog" onClick={() => openMenu()}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 5.5h14M3 10h14M3 14.5h14" />
        </svg>
        <span>Menu</span>
      </button>
      <dialog id="menubox" aria-label="Menu" tabIndex={-1} onClick={outside} onClose={closed}>
        <Bar title="Menu" closeId="menuoff" onClose={() => sheet().close()} />
        <div>
          <div id="trips-in">
            <h2>Trips</h2>
            <p>
              Your saved trips, and new ones: along a drive of your own, all of Ohio, or one region
              at a time.
            </p>
            <button
              id="plan"
              disabled={!props.canPlan}
              onClick={() => {
                sheet().close();
                props.actions.plan();
              }}
            >
              Trips
            </button>
          </div>
          <div id="numbers-in">
            <h2>Your numbers</h2>
            <button id="shownumbers" disabled={!props.ready} onClick={props.openNumbers}>
              Statistics and badges
            </button>
          </div>
          <Safe part="Backup">
            <Backup
              {...props}
              onFriendsFile={b => {
                document.getElementById('friends')?.scrollIntoView();
                flow.meet(b);
              }}
            />
          </Safe>
          <Safe part="Friends">
            <Friends {...props} flow={flow} />
          </Safe>
          <Safe part="Settings">
            <Settings {...props} {...{news, checked}} onNews={setNews} onChecked={setChecked} />
          </Safe>
        </div>
      </dialog>
    </>
  );
}
