// What restoring a backup changes on this phone.
import {readVisits, withOwn, type BackupFile} from './backup.ts';
import {counted, type PlaceId} from './ids.ts';
import type {Codes, Photo, Visit, Visits} from './types.ts';

// Decides what a backup changes on this phone. Nothing already here is lost: a visit in the file is
// used only if this phone doesn't have it, or if the file's copy is newer.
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
};
export function planRestore(
  backup: Pick<BackupFile, 'data' | 'zip'>,
  by: Codes,
  saved: Visits,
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
  return plan;
}
