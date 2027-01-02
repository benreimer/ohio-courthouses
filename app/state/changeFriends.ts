// What can change about friends.
import type {BackupFile} from '../backup/backup.ts';
import {nextColor, oldPhotos, planMerge, replacedBy, type Merged} from '../friends/friends.ts';
import {newFriendId, type FriendId} from '../shared/ids.ts';
import type {Color, Friend, Saved} from '../shared/types.ts';
import {not, swap, type Core} from './core.ts';

export function friendChanges({store, get, set, inTurn, write}: Core) {
  return {
    // Each takes an id and looks the friend up when its turn comes, because the screen
    // may still show them as they were. Each answers once the phone has it, or why it doesn't.
    // friend: who it is, if the screen knew them. color: only if one was picked
    merge: (b: BackupFile, friend: FriendId | undefined, name: string, color?: Color) =>
      inTurn(async (): Promise<Merged> => {
        const friends = [...get().friends.values()];
        const old = replacedBy(b.owner, friend, name, friends);
        const id = old ? old.id : newFriendId();
        const {visits, photos, missing, strangers} = planMerge(b, get().byId, id, old);
        if (!Object.keys(visits).length) return {ok: false, why: 'empty'};
        const p: Friend = {
          id,
          name: old ? old.name : name,
          color: color ?? old?.color ?? nextColor(friends),
          owner: b.owner || (old ? old.owner : ''),
          mergedAt: new Date().toISOString(),
          visits,
        };
        const saved = await write(store.saveFriend(p, {add: photos, drop: oldPhotos(old, visits)}));
        if (!saved.ok) return saved;
        // someone new is shown at once, whoever was picked before
        const showFriend = old ? get().showFriend : '';
        if (showFriend !== get().showFriend) store.setSetting('showFriend', showFriend);
        set({friends: swap(get().friends, id, p), showFriend});
        return {ok: true, friend: p, old, missing, strangers};
      }),
    edit: (id: FriendId, change: Partial<Pick<Friend, 'name' | 'color'>>) =>
      inTurn(async (): Promise<Saved> => {
        const friend = get().friends.get(id);
        if (!friend) return not('gone');
        const p = {...friend, ...change};
        const saved = await write(store.saveFriend(p));
        if (saved.ok) set({friends: swap(get().friends, id, p)});
        return saved;
      }),
    remove: (id: FriendId) =>
      inTurn(async (): Promise<Saved<{name: string}>> => {
        const friend = get().friends.get(id);
        if (!friend) return not('gone');
        const saved = await write(store.removeFriend(friend));
        if (!saved.ok) return saved;
        set({friends: swap(get().friends, id, null)});
        return {ok: true, name: friend.name};
      }),
  };
}
