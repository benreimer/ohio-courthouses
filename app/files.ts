// Makes the files that leave the app: a backup, and a spreadsheet. share.ts hands them over.
import {backupEntry, backupText, countiesWithVisits, csv, photoFileName} from './backup.ts';
import {today} from './dates.ts';
import {makeZip} from './zip.ts';
import {photo} from './store.ts';
import type {State} from './types.ts';
import type {Finished} from './actions.ts';

export async function backupFile({counties, visits, me}: State): Promise<Finished> {
  // before anything is read. Whatever is saved while the file is being made isn't in it, so
  // it has to count as changed since
  const at = new Date().toISOString();
  const files: [string, Uint8Array<ArrayBuffer>][] = [];
  const entries: ReturnType<typeof backupEntry>[] = [];
  for (const x of countiesWithVisits(counties, visits)) {
    const {c, v} = x;
    const photos: {id: string; file: string}[] = [];
    if (v)
      for (const id of v.photoIds) {
        const p = await photo(id);
        if (!p) continue;
        const file = photoFileName(c, v, id);
        files.push([file, new Uint8Array(p.data)]);
        photos.push({id, file});
      }
    entries.push(backupEntry(x, photos));
  }
  const zip = makeZip([
    ['visits.json', new TextEncoder().encode(backupText(me, entries, at))],
    ...files,
  ]);
  return {
    file: new File([zip], `ohio-courthouse-backup-${today()}.zip`, {type: 'application/zip'}),
    at,
  };
}
export const spreadsheetFile = ({counties, visits}: State) =>
  new File([csv(countiesWithVisits(counties, visits))], `ohio-courthouse-visits-${today()}.csv`, {
    type: 'text/csv',
  });
