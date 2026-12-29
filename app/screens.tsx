// The one place React starts. Each part reads what it needs from the shared data, and is drawn again only when that changes.
// The map and the header are still drawn by main.js, and will join these.
import {useMemo, useSyncExternalStore} from 'react';
import {createPortal, flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {Card} from './Card.tsx';
import {List} from './List.tsx';
import {Menu, openMenu} from './Menu.tsx';
import {NearMe} from './NearMe.tsx';
import {Safe} from './Safe.tsx';
import {shared, type State} from './state.ts';
import {note} from './note.ts';
import {milesTo, nearing, placesOf} from './places.ts';
import {shrink} from './photos.ts';
import {notKept} from './logic.js';
import {settled} from './store.js';
import {backupFile, spreadsheetFile} from './files.ts';
import type {BackupActions, CardActions, FriendsActions, NearActions, SettingsActions} from './actions.ts';

const useShared = <K extends keyof State>(name: K): State[K] => useSyncExternalStore(shared.watch, () => shared.get()[name]);
const version = document.querySelector<HTMLMetaElement>('meta[name=app-version]')!.content;

const openFromList = (id: string) => shared.openCounty(id, 'list');
function usePlaces() {
  const counties = useShared('counties'), visits = useShared('visits'), friends = useShared('friends'), goal = useShared('goal'), near = useShared('near');
  return useMemo(() => placesOf({counties, visits, friends, goal, near}), [counties, visits, friends, goal, near]);
}
function ListPart() {
  const places = usePlaces(), near = useShared('near'), ready = useShared('ready');
  return <List places={places} within={nearing(near) ? near.miles : null} ready={ready} onOpen={openFromList}/>;
}

const {merge, rename, remove, restore, backedUp, useMapsApp} = shared, finishTyping = () => { note.finish(); };
const menuActions: BackupActions & FriendsActions & SettingsActions = {
  finishTyping, merge, rename, remove, restore, backedUp, useMapsApp,
  async backup() { await settled(); return backupFile(shared.get()); },   // after anything still being saved, so a visit that doesn't fit is not in it
  spreadsheet: () => spreadsheetFile(shared.get()),
};
function MenuPart() {
  const visits = useShared('visits'), friends = useShared('friends'), lastBackup = useShared('lastBackup');
  const pals = useMemo(() => [...friends.values()], [friends]), changed = useMemo(() => notKept(visits, lastBackup), [visits, lastBackup]);
  return <Menu visits={visits.size} changed={changed} lastBackup={lastBackup} ready={useShared('ready')} me={useShared('me')} friends={pals} mapsApp={useShared('mapsApp')} version={version} actions={menuActions}/>;
}

const nearActions: NearActions = {nearNow: () => shared.get().near, move: shared.moveNear, aim: shared.aim};
function NearPart() {
  const places = usePlaces(), near = useShared('near'), towns = useShared('towns'), picking = useShared('picking'), ready = useShared('ready');
  return places.length > 0 && <NearMe near={near} places={places} towns={towns} picking={picking} ready={ready} actions={nearActions}/>;
}

function closeCard() {   // back to the row it was opened from
  const {open} = shared.get(); shared.closeCounty(); if (open?.from === 'list') document.querySelector<HTMLElement>(`#rows [data-f="${open.id}"]`)?.focus({preventScroll: true});
}
const cardActions: CardActions = {
  finishTyping, useMapsApp, save: shared.saveVisit, typeNote: note.type, leaveNote: () => { note.leave(); }, close: closeCard,
  visitNow(id) { note.finish(); return shared.get().visits.get(id) ?? null; },
  addPhotos(id, files) { note.finish(); return shared.addPhotos(id, files, shrink); },
};
function CardPart() {
  const open = useShared('open'), byCode = useShared('byCode'), visits = useShared('visits'), friends = useShared('friends'), near = useShared('near'), adding = useShared('adding');
  const mapsApp = useShared('mapsApp'), ready = useShared('ready'), trouble = useShared('trouble'), pals = useMemo(() => [...friends.values()], [friends]);
  const id = open?.id ?? '', county = byCode.get(id); if (!open || !county) return null;
  return <Card key={open.n} county={county} from={open.from} visit={visits.get(id) ?? null} second={visits.get(id + '-2') ?? null} adding={adding.get(id) ?? 0} miles={milesTo(near, county)} start={near.label ?? ''} friends={pals} mapsApp={mapsApp} ready={ready} trouble={trouble} actions={cardActions}/>;
}

export function showScreens() {
  const at = (id: string) => document.getElementById(id)!;
  flushSync(() => createRoot(document.createDocumentFragment()).render(<>
    {createPortal(<Safe part="Near me"><NearPart/></Safe>, at('near'))}
    {createPortal(<Safe part="The list"><ListPart/></Safe>, at('list'))}
    {createPortal(<MenuPart/>, at('menu'))}
    {createPortal(<Safe part="The card"><CardPart/></Safe>, at('open'))}
  </>));   // drawn at once, so there is something to see while the map loads
}
export {openMenu, flushSync as drawNow};
