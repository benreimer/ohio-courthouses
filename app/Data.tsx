// Backup and Friends together, because a friend's file can be given to either one.
import {Backup, type BackupProps} from './Backup.tsx';
import {Friends, useFriends, type FriendsProps} from './Friends.tsx';
export type DataProps = BackupProps & FriendsProps;
export function Data(props: DataProps) {
  const flow = useFriends(props);
  return <><Backup {...props} onFriendsFile={b => { document.getElementById('friends')?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); flow.meet(b); }}/><Friends {...props} flow={flow}/></>;
}
