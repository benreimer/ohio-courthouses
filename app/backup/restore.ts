// What restoring a backup changes on this phone.
import {readDrives, readTrips, readVisits, strangers, withOwn, type BackupFile} from './backup.ts';
import {counted, type PlaceId} from '../shared/ids.ts';
import {freeName} from '../shared/names.ts';
import type {DayMiles, Sites, Photo, SavedTrip, State, Visit, Visits} from '../shared/types.ts';

// Decides what a backup changes on this phone. Nothing already here is lost: a visit in the file is
// used only if this phone doesn't have it, or if the file's copy is newer. A saved trip is used
// only if this phone doesn't have it, because the one that is here knows its own start and end. The
// miles of a day go by the same rule as a visit.
// take and photos are written, and drop is deleted. spare: photos of visits that stay as they are.
// They are only needed if the phone has lost its own
export type RestorePlan = {
  take: [PlaceId, Visit][];
  photos: Photo[];
  drop: string[];
  spare: {id: PlaceId; photo: Photo}[];
  added: number;
  newer: number;
  same: number;
  missing: number;
  trips: SavedTrip[];
  tripsHere: number;
  drives: DayMiles[];
  drivesHere: number;
  strangers: number; // visits to places this version doesn't have
};
// what a restore answers. back: photos the phone had lost
export type Restored = RestorePlan & {back: number};
export function planRestore(
  backup: Pick<BackupFile, 'data' | 'zip'>,
  by: Sites,
  saved: Visits,
  savedTrips: State['savedTrips'] = new Map(),
  drives: State['drives'] = new Map(),
): RestorePlan {
  const plan: RestorePlan = {
    take: [],
    photos: [],
    drop: [],
    spare: [],
    added: 0,
    newer: 0,
    same: 0,
    missing: 0,
    trips: [],
    tripsHere: 0,
    drives: [],
    drivesHere: 0,
    strangers: strangers(backup, by),
  };
  for (const read of readVisits(backup, by)) {
    const {id, photos} = read;
    const old = saved.get(id);
    const {visit, missing} = withOwn(read, p => !!old?.photoIds.includes(p));
    const counts = counted(id);
    plan.missing += missing;
    if (old && !(visit.updatedAt > old.updatedAt)) {
      if (counts) plan.same++;
      for (const photo of photos) if (old.photoIds.includes(photo.id)) plan.spare.push({id, photo});
      continue;
    }
    if (old) plan.drop.push(...old.photoIds.filter(p => !visit.photoIds.includes(p)));
    if (counts && old) plan.newer++;
    else if (counts) plan.added++;
    plan.take.push([id, visit]);
    plan.photos.push(...photos);
  }
  for (const trip of readTrips(backup, by)) {
    if (savedTrips.has(trip.id)) plan.tripsHere++;
    else {
      const name = freeName(trip.name, [...savedTrips.values(), ...plan.trips]);
      plan.trips.push({...trip, name});
    }
  }
  for (const drive of readDrives(backup)) {
    const old = drives.get(drive.day);
    if (old && !(drive.updatedAt > old.updatedAt)) plan.drivesHere++;
    else plan.drives.push(drive);
  }
  return plan;
}
