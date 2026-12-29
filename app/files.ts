// Makes the files that leave the app: a backup, and a spreadsheet. share.ts hands them over.
import {backupText, csv, entry, logged, photoFile, today} from './logic.js';
import {makeZip} from './zip.js';
import {photo} from './store.js';
import type {State} from './state.ts';
import type {Finished} from './actions.ts';

export async function backupFile({counties, visits, me}: State): Promise<Finished> {
  const files: [string, Uint8Array][] = [], entries: ReturnType<typeof entry>[] = [];
  for (const x of logged(counties, visits)) {
    const {c, v} = x, photos: {id: string; file: string}[] = [];
    for (const id of v ? v.p : []) {
      const p = await photo(id); if (!p) continue;
      const file = photoFile(c, v, id); files.push([file, new Uint8Array(p.data)]); photos.push({id, file});
    }
    entries.push(entry(x, photos));
  }
  const zip = makeZip([['visits.json', new TextEncoder().encode(backupText(me, entries, new Date().toISOString()))], ...files]);
  return {file: new File([zip], `ohio-courthouse-backup-${today()}.zip`, {type: 'application/zip'}), at: new Date().toISOString()};
}
export const spreadsheetFile = ({counties, visits}: State) => new File([csv(logged(counties, visits))], `ohio-courthouse-visits-${today()}.csv`, {type: 'text/csv'});
