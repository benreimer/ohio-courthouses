// The one place React starts. Each part reads what it needs from the shared data, and is drawn again only when that changes.
// The map, the card and near me are still drawn by main.js, and will join these one at a time.
import {useMemo, useSyncExternalStore} from 'react';
import {createPortal, flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {List} from './List.tsx';
import {Menu, openMenu} from './Menu.tsx';
import {Safe} from './Safe.tsx';
import {shared, type State} from './state.ts';
import {nearing, placesOf} from './places.ts';
import {notKept} from './logic.js';
import {settled} from './store.js';
import {backupFile, spreadsheetFile} from './files.ts';
import type {BackupActions, FriendsActions, SettingsActions} from './actions.ts';

const useShared = <K extends keyof State>(name: K): State[K] => useSyncExternalStore(shared.watch, () => shared.get()[name]);
type FromMain = {onOpen: (id: string) => void; finishTyping: () => void; restored: () => void};   // what the card in main.js still does itself
const version = document.querySelector<HTMLMetaElement>('meta[name=app-version]')!.content;

function ListPart({onOpen}: Pick<FromMain, 'onOpen'>) {
  const counties = useShared('counties'), visits = useShared('visits'), friends = useShared('friends'), goal = useShared('goal'), near = useShared('near'), ready = useShared('ready');
  const places = useMemo(() => placesOf({counties, visits, friends, goal, near}), [counties, visits, friends, goal, near]);
  return <List places={places} within={nearing(near) ? near.miles : null} ready={ready} onOpen={onOpen}/>;
}
function MenuPart({actions}: {actions: BackupActions & FriendsActions & SettingsActions}) {
  const visits = useShared('visits'), friends = useShared('friends'), lastBackup = useShared('lastBackup');
  const pals = useMemo(() => [...friends.values()], [friends]), changed = useMemo(() => notKept(visits, lastBackup), [visits, lastBackup]);
  return <Menu visits={visits.size} changed={changed} lastBackup={lastBackup} ready={useShared('ready')} me={useShared('me')} friends={pals} mapsApp={useShared('mapsApp')} version={version} actions={actions}/>;
}

export function showScreens({onOpen, finishTyping, restored}: FromMain) {
  const {merge, rename, remove, backedUp, useMapsApp} = shared, at = (id: string) => document.getElementById(id)!;
  const actions = {
    finishTyping, merge, rename, remove, backedUp, useMapsApp,
    async backup() { await settled(); return backupFile(shared.get()); },   // after anything still being saved, so a visit that doesn't fit is not in it
    spreadsheet: () => spreadsheetFile(shared.get()),
    async restore(b: Parameters<typeof shared.restore>[0]) { const text = await shared.restore(b); restored(); return text; },
  };
  flushSync(() => createRoot(document.createDocumentFragment()).render(<>
    {createPortal(<Safe part="The list"><ListPart onOpen={onOpen}/></Safe>, at('list'))}
    {createPortal(<MenuPart actions={actions}/>, at('menu'))}
  </>));   // drawn at once, so there is something to see while the map loads
}
export {openMenu};
