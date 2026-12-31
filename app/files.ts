// Makes the files that leave the app: a backup, and a spreadsheet. share.ts hands them over.
import {pictureIn} from './backup.ts';
import {writeBackup} from './backupKinds.ts';
import {tripForBackup} from './tripBackup.ts';
import {csv} from './spreadsheet.ts';
import {countiesWithVisits} from './visits.ts';
import {dayAndTime} from './dates.ts';
import {courthouse} from './ids.ts';
import {makeZip} from './zip.ts';
import {photo} from './store.ts';
import type {Picture, State, ToBackUp} from './types.ts';
import type {Finished, Lost} from './actions.ts';

export async function backupFile(now: () => State): Promise<Finished> {
  const {counties, visits, savedTrips, me, ...places} = now();
  // before anything is read. Whatever is saved while the file is being made isn't in it, so
  // it has to count as changed since
  const start = new Date();
  const at = start.toISOString();
  const entries: ToBackUp[] = [];
  const lost: Lost[] = [];
  for (const x of countiesWithVisits(counties, visits)) {
    const {c, v} = x;
    const photos: Picture[] = [];
    for (const id of v?.photoIds ?? []) {
      const bytes = pictureIn(await photo(id));
      // one that was deleted just now isn't lost
      if (bytes || now().visits.get(courthouse(c.fips))?.photoIds.includes(id))
        photos.push({id, bytes});
    }
    const gone = photos.filter(p => !p.bytes).length;
    if (gone) lost.push({county: c.county, photos: gone});
    entries.push({...x, photos});
  }
  const trips = [...savedTrips.values()].map(t => tripForBackup(t, places));
  const zip = makeZip(writeBackup(me, at, entries, trips));
  return {
    file: new File([zip], `ohio-courthouse-backup-${dayAndTime(start)}.zip`, {
      type: 'application/zip',
    }),
    at,
    lost,
  };
}
export const spreadsheetFile = ({counties, visits}: State) =>
  new File(
    [csv(countiesWithVisits(counties, visits))],
    `ohio-courthouse-visits-${dayAndTime(new Date())}.csv`,
    {
      type: 'text/csv',
    },
  );
