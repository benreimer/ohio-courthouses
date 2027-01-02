// The note being typed. It is saved a moment after typing stops, or at once when something can't
// wait: another change to the visit, the card closing, or the app being put away.
import {shared} from './state.ts';
import type {State, Visit} from '../shared/types.ts';
import type {PlaceId} from '../shared/ids.ts';
type Typed = {id: PlaceId; text: string; saved: (text: string) => void};
type Store = {
  get: () => Pick<State, 'visits'>;
  saveVisit: (id: PlaceId, visit: Visit) => Promise<boolean>;
};

export function makeNote({get, saveVisit}: Store, ms = 1200) {
  let typed: Typed | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let card = 0;
  async function finish() {
    // asks for the save before anything else can run
    clearTimeout(timer);
    const mine = typed;
    const on = card;
    const v = mine && get().visits.get(mine.id);
    typed = null;
    if (!mine || !v) return;
    // it is still on the screen, so it goes with the next save, unless more has been typed since
    if (v.notes === mine.text || (await saveVisit(mine.id, {...v, notes: mine.text})))
      mine.saved(mine.text);
    else if (on === card) typed ??= mine;
  }
  return {
    // saved: told once the phone has these words
    type(id: PlaceId, text: string, saved: Typed['saved']) {
      typed = {id, text, saved};
      clearTimeout(timer);
      timer = setTimeout(finish, ms);
    },
    finish,
    // the card is closing, so this is its last chance
    leave() {
      const job = finish();
      card++;
      return job;
    },
  };
}
export const note = makeNote(shared);
