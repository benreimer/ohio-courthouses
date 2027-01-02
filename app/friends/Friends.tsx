// Friends: merging their backup files, changing their name or color, and removing them. Their
// visits are never mixed into yours.
import {useState} from 'react';
import {ColorPick} from './ColorPick.tsx';
import {NameForm} from '../ui/NameForm.tsx';
import {PickBackup} from '../backup/PickBackup.tsx';
import {nextColor, whose} from './friends.ts';
import {named} from '../shared/names.ts';
import {Ask} from '../ui/Ask.tsx';
import {askRemoveFriend} from '../ui/askView.ts';
import {askHint, friendLines, nameTakenBy, OWN_FILE, READING} from './friendsView.ts';
import type {FriendsActions} from '../screens/actions.ts';
import type {BackupFile} from '../backup/backup.ts';
import type {FriendId} from '../shared/ids.ts';
import type {Color, Friend} from '../shared/types.ts';

export type FriendsProps = {friends: Friend[]; ready: boolean; me: string; actions: FriendsActions};
// what the form is for. edit: the friend's id. color: only once one is picked, because until then a
// friend keeps theirs and a new one gets the next that is free
type Asking = ({merge: BackupFile} | {edit: FriendId}) & {color?: Color};

// Kept apart from the drawing, because a friend's file can also arrive through Restore.
export function useFriends({friends, me, actions}: FriendsProps) {
  const [met, say] = useState('');
  const [asking, setAsking] = useState<Asking | null>(null);
  // leaving: the id of the friend whose Remove was tapped
  const [leaving, setLeaving] = useState<FriendId | null>(null);
  async function meet(b: BackupFile) {
    const who = whose(b.owner, me, friends);
    if (who === 'you') return say(OWN_FILE);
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
      say(await actions.merge(asking.merge, other?.id, name, asking.color));
      return '';
    }
    const {edit, color} = asking;
    if (other && other.id !== edit) return nameTakenBy(other.name);
    setAsking(null);
    say(await actions.edit(edit, color ? {name, color} : {name}));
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
  const changing = asking && 'edit' in asking ? friends.find(p => p.id === asking.edit) : undefined;
  const pick = (color: Color) => setAsking(a => a && {...a, color});
  async function remove(id: FriendId) {
    setLeaving(null);
    say(await actions.remove(id));
  }
  return (
    <div id="friends">
      <h2>Friends</h2>
      <p>
        Merge a friend's backup file to see their visits on your map in their own color, with
        stripes where you have both been. Your own visits don't change.
      </p>
      <ul id="pallist">
        {lines.map(({friend: p, detail}) => (
          <li key={p.id}>
            <span>
              <b>
                <i className={p.color} />
                {p.name}
              </b>
              <small>{detail}</small>
            </span>
            <button
              aria-label={`Edit ${p.name}`}
              onClick={() => {
                say('');
                setAsking({edit: p.id});
              }}
            >
              Edit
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
        >
          <ColorPick value={asking.color ?? nextColor(friends)} onPick={pick} />
        </NameForm>
      )}
      {changing && (
        <NameForm
          key={changing.id}
          id="pal"
          placeholder="Their name"
          ask="Name"
          hint=""
          go="Save"
          first={changing.name}
          onName={answer}
          onCancel={() => setAsking(null)}
        >
          <ColorPick value={asking?.color ?? changing.color} onPick={pick} />
        </NameForm>
      )}
      <div>
        <PickBackup
          id="pal"
          label="Merge a friend's file"
          ready={ready}
          onStart={() => {
            actions.finishTyping();
            setAsking(null);
            say(READING);
          }}
          onRead={meet}
          onBad={say}
        />
      </div>
      <p id="met" role="status">
        {met}
      </p>
      <p>
        To share yours, tap Back up and send them the file. It holds your notes, photos and saved
        trips, but not your friends' visits or your exact location.
      </p>
    </div>
  );
}
