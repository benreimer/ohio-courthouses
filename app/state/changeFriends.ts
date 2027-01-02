// What can change about friends.
import type {BackupFile} from '../backup/backup.ts';
import {nextColor, oldPhotos, planMerge, replacedBy} from '../friends/friends.ts';
import {GONE, mergedText, NOTHING_MERGED, removedText} from '../friends/friendsView.ts';
import {notMerged, notSaved} from './troubleView.ts';
import {newFriendId, type FriendId} from '../shared/ids.ts';
import type {Color, Friend} from '../shared/types.ts';
import {swap, type Core} from './core.ts';

export function friendChanges({store, get, set, inTurn}: Core) {
  return {
    // Each takes an id and looks the friend up when its turn comes, because the screen
    // may still show them as they were.
    // friend: who it is, if the screen knew them. color: only if one was picked
    merge: (b: BackupFile, friend: FriendId | undefined, name: string, color?: Color) =>
      inTurn(async () => {
        const friends = [...get().friends.values()];
        const old = replacedBy(b.owner, friend, name, friends);
        const id = old ? old.id : newFriendId();
        const {visits, photos, missing, strangers} = planMerge(b, get().byId, id, old);
        if (!Object.keys(visits).length) return NOTHING_MERGED;
        const p: Friend = {
          id,
          name: old ? old.name : name,
          color: color ?? old?.color ?? nextColor(friends),
          owner: b.owner || (old ? old.owner : ''),
          mergedAt: new Date().toISOString(),
          visits,
        };
        try {
          await store.saveFriend(p, {add: photos, drop: oldPhotos(old, visits)});
        } catch (e) {
          return notMerged(store.isFull(e));
        }
        // someone new is shown at once, whoever was picked before
        const showFriend = old ? get().showFriend : '';
        if (showFriend !== get().showFriend) store.setSetting('showFriend', showFriend);
        set({friends: swap(get().friends, id, p), showFriend});
        return mergedText(p.name, old, visits, missing, strangers);
      }),
    edit: (id: FriendId, change: Partial<Pick<Friend, 'name' | 'color'>>) =>
      inTurn(async () => {
        const friend = get().friends.get(id);
        if (!friend) return GONE;
        const p = {...friend, ...change};
        try {
          await store.saveFriend(p);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        set({friends: swap(get().friends, id, p)});
        return '';
      }),
    remove: (id: FriendId) =>
      inTurn(async () => {
        const friend = get().friends.get(id);
        if (!friend) return GONE;
        try {
          await store.removeFriend(friend);
        } catch (e) {
          return notSaved(store.isFull(e));
        }
        set({friends: swap(get().friends, id, null)});
        return removedText(friend.name);
      }),
  };
}
