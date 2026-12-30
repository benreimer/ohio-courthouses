// Back up, restore and the spreadsheet.
import {useRef, useState} from 'react';
import {PickBackup} from './PickBackup.tsx';
import {keptText} from './backupView.ts';
import {hand} from './share.ts';
import type {BackupActions, Finished} from './actions.ts';
import type {BackupFile} from './backup.ts';

export type BackupProps = {
  visits: number;
  changed: number;
  lastBackup: string;
  ready: boolean;
  me: string;
  actions: BackupActions;
};
export function Backup({
  visits,
  changed,
  lastBackup,
  ready,
  me,
  actions,
  onFriendsFile,
}: BackupProps & {onFriendsFile: (b: BackupFile) => void}) {
  const [told, tell] = useState('');
  const busy = useRef(false);
  // a finished file the phone wants a fresh tap for
  const [waiting, setWaiting] = useState<Finished | null>(null);
  // a backup from another phone, waiting for "mine" or "a friend's"
  const [asked, setAsked] = useState<BackupFile | null>(null);

  async function backUp() {
    if (busy.current) return;
    busy.current = true;
    actions.finishTyping();
    tell(waiting ? '' : 'Making your backup…');
    try {
      const made = waiting ?? (await actions.backup());
      const result = await hand(made.file, !!waiting);
      if (result === 'made') {
        actions.backedUp(made.at);
        setWaiting(null);
        tell(`Made ${made.file.name}.`);
      } else if (result === 'cancelled') tell('Nothing was saved.');
      else {
        setWaiting(made);
        tell('Your backup is ready. Tap Save backup file.');
      }
    } catch {
      tell("The backup couldn't be made. Close the app, open it again and retry.");
    }
    busy.current = false;
  }
  async function spreadsheet() {
    actions.finishTyping();
    tell('');
    setWaiting(null);
    const file = actions.spreadsheet();
    tell((await hand(file, true)) === 'made' ? `Made ${file.name}.` : 'Nothing was saved.');
  }
  async function restore(b: BackupFile) {
    setAsked(null);
    tell('Restoring…');
    tell(await actions.restore(b));
  }
  function read(b: BackupFile) {
    if (b.owner && b.owner !== me) {
      tell('');
      setAsked(b);
    } else restore(b);
  }
  return (
    <div id="export">
      <h2>Backup</h2>
      <p>
        Your visits are only on this phone. A backup file holds your visits, notes and photos, so
        keep one somewhere else. Saved trips aren't in it.
      </p>
      <p id="kept">{keptText({visits, lastBackup, changed})}</p>
      <div>
        <button id="zip" disabled={!visits} onClick={backUp}>
          {waiting ? 'Save backup file' : 'Back up'}
        </button>
        <PickBackup
          id="old"
          label="Restore"
          ready={ready}
          onStart={() => {
            actions.finishTyping();
            setAsked(null);
          }}
          onRead={read}
          onBad={tell}
        />
        <button id="csv" disabled={!visits} onClick={spreadsheet}>
          Spreadsheet (CSV)
        </button>
      </div>
      <p id="told" role="status">
        {asked ? (
          <>
            That backup was made on another phone. Whose is it?{' '}
            <button id="ismine" onClick={() => restore(asked)}>
              Mine
            </button>{' '}
            <button
              id="istheirs"
              onClick={() => {
                setAsked(null);
                onFriendsFile(asked);
              }}
            >
              A friend's
            </button>
          </>
        ) : (
          told
        )}
      </p>
    </div>
  );
}
