// What Friends in the menu can ask the rest of the app to do.
import type {BackupFile} from '../backup/backup.ts';
import type {FriendId} from '../shared/ids.ts';
import type {Color, Friend, Saved, Typing} from '../shared/types.ts';
import type {Merged} from './friends.ts';
// Each answers whether the phone has it. One that fails changes nothing.
export type FriendsActions = Typing & {
  // friend and id: the friend's id, never a copy of the friend, which could be out of date
  // color: only if one was picked
  merge(b: BackupFile, friend: FriendId | undefined, name: string, color?: Color): Promise<Merged>;
  edit(id: FriendId, change: Partial<Pick<Friend, 'name' | 'color'>>): Promise<Saved>;
  remove(id: FriendId): Promise<Saved<{name: string}>>;
};
