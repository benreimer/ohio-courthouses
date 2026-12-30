// The button that asks for a backup file and reads it. Restore and
// Merge a friend's file both use it.
import type {ChangeEvent} from 'react';
import {readBackup, type BackupFile} from './backup.ts';
import {unreadable} from './backupView.ts';
export function PickBackup({
  id,
  label,
  ready,
  onStart,
  onRead,
  onBad,
}: {
  id: string;
  label: string;
  ready: boolean;
  onStart: () => void;
  onRead: (b: BackupFile) => void;
  onBad: (why: string) => void;
}) {
  async function chosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return; // emptied, so the same file can be chosen again
    onStart();
    let b: BackupFile;
    try {
      b = readBackup(await file.arrayBuffer());
    } catch (e) {
      return onBad(unreadable(file.name, e));
    }
    onRead(b);
  }
  return (
    <label className="pick" htmlFor={id}>
      {label}
      <input
        id={id}
        type="file"
        accept=".zip,.json,application/zip,application/json"
        disabled={!ready}
        onChange={chosen}
      />
    </label>
  );
}
