// What Friends in the menu can ask the rest of the app to do.
import type {BackupFile} from '../backup/backup.ts';
import type {FriendId} from '../shared/ids.ts';
import type {Color, Friend, Typing} from '../shared/types.ts';
// Each answers with what to tell the person. A failed save is told too, and changes nothing.
export type FriendsActions = Typing & {
  // friend and id: the friend's id, never a copy of the friend, which could be out of date
  // color: only if one was picked
  merge(b: BackupFile, friend: FriendId | undefined, name: string, color?: Color): Promise<string>;
  edit(id: FriendId, change: Partial<Pick<Friend, 'name' | 'color'>>): Promise<string>;
  remove(id: FriendId): Promise<string>;
};
