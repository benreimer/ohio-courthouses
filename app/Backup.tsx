// Back up, restore and the spreadsheet.
import {useEffect, useRef, useState} from 'react';
import {PickBackup} from './PickBackup.tsx';
import {
  backupMade,
  keptText,
  MAKING,
  NOT_MADE,
  NOT_SAVED,
  RESTORING,
  SHEET_AGAIN,
  sheetMade,
  TAP_AGAIN,
  WHOSE,
} from './backupView.ts';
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
  // a file is on its way out. Only one share sheet can be open, so the buttons share this
  const busy = useRef(false);
  const line = useRef<HTMLParagraphElement>(null);
  // a long answer would end below a small screen
  useEffect(() => {
    if (told) line.current?.scrollIntoView({block: 'nearest'});
  }, [told]);
  // a finished file the phone wants a fresh tap for
  const [waiting, setWaiting] = useState<Finished | null>(null);
  const sheetAgain = useRef(false); // the same, for the spreadsheet
  // a backup from another phone, waiting for "mine" or "a friend's"
  const [asked, setAsked] = useState<BackupFile | null>(null);

  async function oneAtATime(send: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    actions.finishTyping();
    try {
      await send();
    } finally {
      busy.current = false;
    }
  }
  async function backUp() {
    tell(waiting ? '' : MAKING);
    try {
      const made = waiting ?? (await actions.backup());
      const result = await hand(made.file, !!waiting);
      if (result === 'made') {
        actions.backedUp(made.at);
        setWaiting(null);
        tell(backupMade(made.file.name, made.lost));
      } else if (result === 'cancelled') tell(NOT_SAVED);
      else {
        setWaiting(made);
        tell(TAP_AGAIN);
      }
    } catch {
      tell(NOT_MADE);
    }
  }
  async function spreadsheet() {
    tell('');
    setWaiting(null);
    const file = actions.spreadsheet();
    const result = await hand(file, sheetAgain.current);
    sheetAgain.current = result === 'tap again';
    tell({made: sheetMade(file.name), cancelled: NOT_SAVED, 'tap again': SHEET_AGAIN}[result]);
  }
  async function restore(b: BackupFile) {
    setAsked(null);
    tell(RESTORING);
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
        <button id="zip" disabled={!visits} onClick={() => oneAtATime(backUp)}>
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
        <button id="csv" disabled={!visits} onClick={() => oneAtATime(spreadsheet)}>
          Spreadsheet (CSV)
        </button>
      </div>
      <p id="told" ref={line} role="status">
        {asked ? (
          <>
            {WHOSE}{' '}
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
