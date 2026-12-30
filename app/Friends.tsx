// Friends: merging their backup files, and renaming or removing them. Their
// visits are never mixed into yours.
import {useState} from 'react';
import {NameForm} from './NameForm.tsx';
import {PickBackup} from './PickBackup.tsx';
import {whose} from './friends.ts';
import {named} from './names.ts';
import {Ask} from './Ask.tsx';
import {askRemoveFriend} from './askView.ts';
import {askHint, friendLines} from './friendsView.ts';
import type {FriendsActions} from './actions.ts';
import type {BackupFile} from './backup.ts';
import type {FriendId} from './ids.ts';
import type {Friend} from './types.ts';

export type FriendsProps = {friends: Friend[]; ready: boolean; me: string; actions: FriendsActions};
// what the name form is for. rename: the friend's id
type Asking = {merge: BackupFile} | {rename: FriendId};

// Kept apart from the drawing, because a friend's file can also arrive through Restore.
export function useFriends({friends, me, actions}: FriendsProps) {
  const [met, say] = useState('');
  const [asking, setAsking] = useState<Asking | null>(null);
  // leaving: the id of the friend whose Remove was tapped
  const [leaving, setLeaving] = useState<FriendId | null>(null);
  async function meet(b: BackupFile) {
    const who = whose(b.owner, me, friends);
    if (who === 'you') return say("That's your own backup. Use Restore for that one.");
    if (who) return say(await actions.merge(b, who.id, who.name));
    say('');
    setAsking({merge: b});
  }
  async function answer(name: string): Promise<string> {
    // '' when the name is fine, or else why it isn't
    if (!asking) return '';
    const other = named(friends, name);
    if ('merge' in asking) {
      setAsking(null);
      say(await actions.merge(asking.merge, other?.id, name));
      return '';
    }
    if (other && other.id !== asking.rename)
      return `You already have a friend called ${other.name}.`;
    setAsking(null);
    say(await actions.rename(asking.rename, name));
    return '';
  }
  // nothing half done is waiting when the menu is opened again
  const reset = () => {
    setAsking(null);
    setLeaving(null);
  };
  return {met, say, asking, setAsking, leaving, setLeaving, meet, answer, reset};
}

export function Friends({
  friends,
  ready,
  actions,
  flow,
}: FriendsProps & {flow: ReturnType<typeof useFriends>}) {
  const {met, say, asking, setAsking, leaving, setLeaving, meet, answer} = flow;
  const lines = friendLines(friends);
  const goes = lines.find(l => l.friend.id === leaving);
  // looked up each time, so a friend who is gone is asked about no more
  const renamed =
    asking && 'rename' in asking ? friends.find(p => p.id === asking.rename) : undefined;
  async function remove(id: FriendId) {
    setLeaving(null);
    say(await actions.remove(id));
  }
  return (
    <div id="friends">
      <h2>Friends</h2>
      <p>
        Merge a friend's backup file to see their visits on your map in gold. Your own visits don't
        change.
      </p>
      <ul id="pallist">
        {lines.map(({friend: p, detail}) => (
          <li key={p.id}>
            <span>
              <b>{p.name}</b>
              <small>{detail}</small>
            </span>
            <button
              aria-label={`Rename ${p.name}`}
              onClick={() => {
                say('');
                setAsking({rename: p.id});
              }}
            >
              Rename
            </button>
            <button
              aria-label={`Remove ${p.name}`}
              onClick={() => {
                say('');
                setLeaving(p.id);
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {goes && (
        <Ask
          question={askRemoveFriend(goes.friend.name, goes.detail)}
          onYes={() => remove(goes.friend.id)}
          onNo={() => setLeaving(null)}
        />
      )}
      {asking && 'merge' in asking && (
        <NameForm
          key="merge"
          id="pal"
          placeholder="Their name"
          ask="Whose file is this?"
          hint={askHint(friends)}
          go="Merge"
          onName={answer}
          onCancel={() => setAsking(null)}
        />
      )}
      {renamed && (
        <NameForm
          key={renamed.id}
          id="pal"
          placeholder="Their name"
          ask="New name"
          hint=""
          go="Save"
          first={renamed.name}
          onName={answer}
          onCancel={() => setAsking(null)}
        />
      )}
      <div>
        <PickBackup
          id="pal"
          label="Merge a friend's file"
          ready={ready}
          onStart={() => {
            actions.finishTyping();
            setAsking(null);
            say('Reading the file…');
          }}
          onRead={meet}
          onBad={say}
        />
      </div>
      <p id="met" role="status">
        {met}
      </p>
      <p>
        To share yours, tap Back up and send them the file. It holds your notes and photos, but not
        your friends' visits or your location.
      </p>
    </div>
  );
}
