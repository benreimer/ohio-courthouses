// Makes the files that leave the app: a backup, and a spreadsheet. share.ts hands them over.
import {backupEntry, backupText, countiesWithVisits, csv, isJpeg, photoFileName} from './backup.ts';
import {today} from './dates.ts';
import {courthouse} from './ids.ts';
import {makeZip} from './zip.ts';
import {photo} from './store.ts';
import type {State} from './types.ts';
import type {Finished, Lost} from './actions.ts';

export async function backupFile(now: () => State): Promise<Finished> {
  const {counties, visits, me} = now();
  // before anything is read. Whatever is saved while the file is being made isn't in it, so
  // it has to count as changed since
  const at = new Date().toISOString();
  const files: [string, Uint8Array<ArrayBuffer>][] = [];
  const entries: ReturnType<typeof backupEntry>[] = [];
  const lost: Lost[] = [];
  for (const x of countiesWithVisits(counties, visits)) {
    const {c, v} = x;
    const photos: {id: string; file: string}[] = [];
    let gone = 0;
    if (v)
      for (const id of v.photoIds) {
        const p = await photo(id);
        const picture = p && new Uint8Array(p.data);
        // a damaged one is as good as gone: the card can't show it, and Restore wouldn't take it
        if (!picture || !isJpeg(picture)) {
          // unless it was deleted just now
          if (now().visits.get(courthouse(c.fips))?.photoIds.includes(id)) gone++;
          continue;
        }
        const file = photoFileName(c, v, id);
        files.push([file, picture]);
        photos.push({id, file});
      }
    if (gone) lost.push({county: c.county, photos: gone});
    entries.push(backupEntry(x, photos));
  }
  const zip = makeZip([
    ['visits.json', new TextEncoder().encode(backupText(me, entries, at))],
    ...files,
  ]);
  return {
    file: new File([zip], `ohio-courthouse-backup-${today()}.zip`, {type: 'application/zip'}),
    at,
    lost,
  };
}
export const spreadsheetFile = ({counties, visits}: State) =>
  new File([csv(countiesWithVisits(counties, visits))], `ohio-courthouse-visits-${today()}.csv`, {
    type: 'text/csv',
  });
