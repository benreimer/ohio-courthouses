// Friends: merging their backup files, and renaming or removing them. Their visits are never mixed into yours.
import {useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {readBackup, type BackupFile} from './backup.ts';
import {unreadable} from './backupView.ts';
import {named, tidyName, whose} from './friends.ts';
import {Ask} from './Ask.tsx';
import {askRemoveFriend} from './askView.ts';
import {askHint, friendLines} from './friendsView.ts';
import type {FriendsActions} from './actions.ts';
import type {FriendId} from './ids.ts';
import type {Friend} from './types.ts';

export type FriendsProps = {friends: Friend[]; ready: boolean; me: string; actions: FriendsActions};
type Asking = {merge: BackupFile} | {rename: FriendId};   // what the name form is for. rename: the friend's id

// Kept apart from the drawing, because a friend's file can also arrive through Restore.
export function useFriends({friends, me, actions}: FriendsProps) {
  const [met, say] = useState(''), [asking, setAsking] = useState<Asking | null>(null), [leaving, setLeaving] = useState<FriendId | null>(null);   // leaving: the id of the friend whose Remove was tapped
  async function meet(b: BackupFile) {
    const who = whose(b.owner, me, friends);
    if (who === 'you') return say("That's your own backup. Use Restore for that one.");
    if (who) return say(await actions.merge(b, who.id, who.name));
    say(''); setAsking({merge: b});
  }
  async function answer(name: string): Promise<string> {   // '' when the name is fine, or else why it isn't
    if (!asking) return '';
    const other = named(friends, name);
    if ('merge' in asking) { setAsking(null); say(await actions.merge(asking.merge, other?.id, name)); return ''; }
    if (other && other.id !== asking.rename) return `You already have a friend called ${other.name}.`;
    setAsking(null); say(await actions.rename(asking.rename, name)); return '';
  }
  const reset = () => { setAsking(null); setLeaving(null); };   // nothing half done is waiting when the menu is opened again
  return {met, say, asking, setAsking, leaving, setLeaving, meet, answer, reset};
}

export function Friends({friends, ready, actions, flow}: FriendsProps & {flow: ReturnType<typeof useFriends>}) {
  const {met, say, asking, setAsking, leaving, setLeaving, meet, answer} = flow, lines = friendLines(friends);
  const goes = lines.find(l => l.friend.id === leaving), renamed = asking && 'rename' in asking ? friends.find(p => p.id === asking.rename) : undefined;   // looked up each time, so a friend who is gone is asked about no more
  async function chosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    actions.finishTyping(); setAsking(null); say('Reading the file…');
    let b: BackupFile; try { b = readBackup(await file.arrayBuffer()); } catch (e) { return say(unreadable(file.name, e)); }
    meet(b);
  }
  async function remove(id: FriendId) { setLeaving(null); say(await actions.remove(id)); }
  return <div id="friends">
    <h2>Friends</h2>
    <p>Merge a friend's backup file to see their visits on your map in gold. Your own visits don't change.</p>
    <ul id="pallist">{lines.map(({friend: p, detail}) => <li key={p.id}><span><b>{p.name}</b><small>{detail}</small></span>
        <button aria-label={`Rename ${p.name}`} onClick={() => { say(''); setAsking({rename: p.id}); }}>Rename</button>
        <button aria-label={`Remove ${p.name}`} onClick={() => { say(''); setLeaving(p.id); }}>Remove</button></li>)}</ul>
    {goes && <Ask question={askRemoveFriend(goes.friend.name, goes.detail)} onYes={() => remove(goes.friend.id)} onNo={() => setLeaving(null)}/>}
    {asking && 'merge' in asking && <NameForm key="merge" ask="Whose file is this?" hint={askHint(friends)} go="Merge" onName={answer} onCancel={() => setAsking(null)}/>}
    {renamed && <NameForm key={renamed.id} ask="New name" hint="" go="Save" first={renamed.name} onName={answer} onCancel={() => setAsking(null)}/>}
    <div><label className="pick" htmlFor="pal">Merge a friend's file<input id="pal" type="file" accept=".zip,.json,application/zip,application/json" disabled={!ready} onChange={chosen}/></label></div>
    <p id="met" role="status">{met}</p>
    <p>To share yours, tap Back up and send them the file. It holds your notes and photos, but not your friends' visits or your location.</p>
  </div>;
}

function NameForm({ask, hint, go, first = '', onName, onCancel}: {ask: string; hint: string; go: string; first?: string; onName: (name: string) => Promise<string>; onCancel: () => void}) {
  const [name, setName] = useState(first), [wrong, setWrong] = useState(''), box = useRef<HTMLInputElement>(null);
  async function submit(e: FormEvent) { e.preventDefault(); const n = tidyName(name); if (!n) return box.current?.focus(); const why = await onName(n); if (why) setWrong(why); }
  return <form id="whose" onSubmit={submit}>
    <label htmlFor="palname" id="palask">{ask}</label>
    <input id="palname" ref={box} type="text" maxLength={40} autoComplete="off" autoCapitalize="words" enterKeyHint="done" placeholder="Their name" autoFocus value={name} onChange={e => setName(e.target.value)}/>
    <p id="palhint">{wrong || hint}</p>
    <div><button id="palok">{go}</button><button type="button" id="palno" onClick={onCancel}>Cancel</button></div>
  </form>;
}
