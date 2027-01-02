// Makes the files that leave the app: a backup, and a spreadsheet. share.ts hands them over.
import {pictureIn} from '../backup/backup.ts';
import {writeBackup} from '../backup/backupKinds.ts';
import {calledOf} from '../places/lists.ts';
import {tripForBackup} from '../backup/tripBackup.ts';
import {csv} from '../backup/spreadsheet.ts';
import {sitesWithVisits} from '../places/visits.ts';
import {dayAndTime} from '../shared/dates.ts';
import {makeZip} from '../backup/zip.ts';
import {photo} from './store.ts';
import type {Picture, State, ToBackUp} from '../shared/types.ts';
import type {Finished, Lost} from '../backup/backupActions.ts';

export async function backupFile(now: () => State): Promise<Finished> {
  const {sites, visits, savedTrips, drives, me, ...places} = now();
  // before anything is read. Whatever is saved while the file is being made isn't in it, so
  // it has to count as changed since
  const start = new Date();
  const at = start.toISOString();
  const entries: ToBackUp[] = [];
  const lost: Lost[] = [];
  for (const x of sitesWithVisits(sites, visits)) {
    const {site, v} = x;
    const photos: Picture[] = [];
    for (const id of v?.photoIds ?? []) {
      const bytes = pictureIn(await photo(id));
      // one that was deleted just now isn't lost
      if (bytes || now().visits.get(site.id)?.photoIds.includes(id)) photos.push({id, bytes});
    }
    const gone = photos.filter(p => !p.bytes).length;
    if (gone) lost.push({place: calledOf(site), photos: gone});
    entries.push({...x, photos});
  }
  const trips = [...savedTrips.values()].map(t => tripForBackup(t, places));
  const zip = makeZip(writeBackup(me, at, entries, trips, [...drives.values()]));
  return {
    file: new File([zip], `ohio-courthouse-backup-${dayAndTime(start)}.zip`, {
      type: 'application/zip',
    }),
    at,
    lost,
  };
}
export const spreadsheetFile = ({sites, visits}: State) =>
  new File(
    [csv(sitesWithVisits(sites, visits))],
    `ohio-courthouse-visits-${dayAndTime(new Date())}.csv`,
    {
      type: 'text/csv',
    },
  );
