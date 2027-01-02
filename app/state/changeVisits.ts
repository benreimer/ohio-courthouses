// What can change about your visits: saving one, its photos, a restore, and whose card is open.
import type * as phone from './store.ts';
import {pictureIn, type BackupFile} from '../backup/backup.ts';
import {planRestore} from '../backup/restore.ts';
import {restoredText} from '../backup/backupView.ts';
import {notRestored, notSaved} from './troubleView.ts';
import {driveId, newPhotoId, type PlaceId} from '../shared/ids.ts';
import type {Open, State, Visit} from '../shared/types.ts';
import {swap, type Core} from './core.ts';

export const NONE: State['adding'] = new Map();

export function visitChanges({store, get, set, inTurn}: Core) {
  let opened = 0;
  // your visits as the phone has them. The shared ones run ahead while a save is being written
  let kept: State['visits'] = get().visits;

  // Shown at once, and taken back if the phone can't write it. also: what
  // else changes at the same moment
  async function save(
    id: PlaceId,
    visit: Visit | null,
    {add = [], drop = []}: phone.Pictures = {},
    also: Partial<State> = {},
  ) {
    const v = visit && {...visit, updatedAt: new Date().toISOString()};
    // before anyone is told, so a screen that asks for a new photo gets it
    const job = store.saveVisit(id, v, {add, drop});
    set({visits: swap(get().visits, id, v), trouble: null, ...also});
    try {
      await job;
      kept = swap(kept, id, v);
      return true;
    } catch (e) {
      // or else it has changed again since, and that change stays
      const current = get().visits.get(id) === (v ?? undefined);
      set({
        visits: current ? swap(get().visits, id, kept.get(id)) : get().visits,
        trouble: {text: notSaved(store.isFull(e)), at: id},
      });
      return false;
    }
  }

  return {
    // as the phone had them when the app was opened
    begin(visits: State['visits']) {
      kept = visits;
    },
    // visit: null removes it. add and drop are photos, and photo ids. Answers whether it was saved.
    saveVisit: (id: PlaceId, visit: Visit | null, pictures: phone.Pictures = {}) =>
      save(id, visit, pictures),
    async addPhotos(
      id: PlaceId,
      files: readonly File[],
      shrink: (file: File) => Promise<ArrayBuffer>,
    ): Promise<number> {
      // one at a time, each onto the visit as it is by then. Answers how many couldn't be read
      const coming = (more: number) => {
        const adding = swap(get().adding, id, (get().adding.get(id) ?? 0) + more);
        return {adding: adding.size ? adding : NONE};
      };
      let bad = 0;
      set(coming(files.length));
      for (const file of files) {
        let data: ArrayBuffer | null = null;
        try {
          data = await shrink(file);
        } catch {
          bad++;
        }
        const v = get().visits.get(id);
        const photo = newPhotoId(); // no visit: it was removed in the meantime
        if (data && v)
          await save(
            id,
            {...v, photoIds: [...v.photoIds, photo]},
            {add: [{id: photo, type: 'image/jpeg', data}]},
            coming(-1),
          );
        else set(coming(-1));
      }
      return bad;
    },
    restore: (b: BackupFile) =>
      inTurn(async () => {
        try {
          await store.settled();
          const was = get().visits;
          const had = kept;
          const plan = planRestore(b, get().byId, was, get().savedTrips, get().drives);
          const back: typeof plan.spare = []; // photos the phone had lost
          for (const x of plan.spare) if (!pictureIn(await store.photo(x.photo.id))) back.push(x);
          const at = new Date().toISOString();
          const trips = plan.trips.map(t => ({...t, updatedAt: at}));
          const changed = [...plan.take.map(([id]) => id), ...back.map(x => x.id)];
          const put = [...changed, ...plan.drives.map(d => driveId(d.day))];
          const restored = put.length
            ? {...get().restored, ...Object.fromEntries(put.map(id => [id, at]))}
            : get().restored;
          const photos = [...plan.photos, ...back.map(x => x.photo)];
          await store.applyRestore({...plan, photos, trips}, restored);
          // one marked in the meantime was written after this, so it stays
          const bring = (into: State['visits'], before: State['visits']) => {
            const all = new Map(into);
            for (const [id, v] of plan.take) if (all.get(id) === before.get(id)) all.set(id, v);
            return all;
          };
          const visits = bring(get().visits, was);
          kept = bring(kept, had);
          const me = b.owner && b.owner !== get().me && !get().lastBackup ? b.owner : get().me;
          // a new phone carries on as the same person
          if (me !== get().me) store.setSetting('me', me);
          const {open} = get();
          // the card starts over, so it looks for its photos again
          const anew = open && changed.includes(open.id);
          const savedTrips = trips.length
            ? new Map([...get().savedTrips, ...trips.map(t => [t.id, t] as const)])
            : get().savedTrips;
          set({
            visits,
            savedTrips,
            drives: plan.drives.length
              ? new Map([...get().drives, ...plan.drives.map(d => [d.day, d] as const)])
              : get().drives,
            me,
            restored,
            trouble: null,
            // a badge from a backup is no news
            open: open && {...open, n: anew ? ++opened : open.n, had: visits},
          });
          return restoredText({...plan, back: back.length});
        } catch (e) {
          return notRestored(store.isFull(e));
        }
      }),
    backedUp(at: string) {
      set({lastBackup: at, tripsBackup: at});
      store.setSetting('lastBackup', at);
      store.setSetting('tripsBackup', at);
    },
    openPlace(id: PlaceId, from: Open['from']) {
      set({open: {id, from, n: ++opened, had: get().visits}});
    },
    closePlace() {
      set({open: null});
    },
  };
}
