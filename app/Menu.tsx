// The menu button at the top, and the sheet it opens: Plan a trip, Backup, Friends and Settings.
// Its × is in a bar that stays at the top while the rest scrolls, so it never covers a button.
import {useState, type MouseEvent} from 'react';
import {Backup, type BackupProps} from './Backup.tsx';
import {Friends, useFriends, type FriendsProps} from './Friends.tsx';
import {Settings, type SettingsProps} from './Settings.tsx';
import {Safe} from './Safe.tsx';
import type {PlanActions} from './actions.ts';
import type {Checked} from './updateView.ts';
export type MenuProps = BackupProps &
  FriendsProps &
  SettingsProps & {canPlan: boolean; actions: PlanActions};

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
        <header className="bar">
          <h2>Menu</h2>
          <button id="menuoff" aria-label="Close" onClick={() => sheet().close()}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </header>
        <div>
          <div id="trips-in">
            <h2>Trips</h2>
            <p>
              Courthouses in driving order: all of Ohio, or one region at a time. Trips you save are
              here too.
            </p>
            <button
              id="plan"
              disabled={!props.canPlan}
              onClick={() => {
                sheet().close();
                props.actions.plan();
              }}
            >
              Plan a trip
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
