// The choices in Settings and at the top.
import {isMapsApp} from '../places/directions.ts';
import type {State} from '../shared/types.ts';
import type {Core} from './core.ts';

export function choiceChanges({store, set}: Core) {
  return {
    setGoal(goal: State['goal']) {
      set({goal});
      store.setSetting('goal', goal);
    },
    showOnly(showFriend: State['showFriend']) {
      set({showFriend});
      store.setSetting('showFriend', showFriend);
    },
    useMapsApp(mapsApp: string) {
      if (!isMapsApp(mapsApp)) return;
      set({mapsApp});
      store.setSetting('mapsApp', mapsApp);
    },
  };
}
