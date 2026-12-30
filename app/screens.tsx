// The whole screen, and the one place React starts. Each part reads what it needs from the shared data, and is drawn again only when that changes.
import {useEffect, useMemo, useSyncExternalStore, type ReactNode} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {Card} from './Card.tsx';
import {Goal, InstallHint, Tally} from './Header.tsx';
import {List} from './List.tsx';
import {Menu, openMenu} from './Menu.tsx';
import {NearMe} from './NearMe.tsx';
import {OhioMap} from './OhioMap.tsx';
import {Safe} from './Safe.tsx';
import {Trips} from './Trips.tsx';
import {shared} from './state.ts';
import type {Showing, State} from './types.ts';
import {note} from './note.ts';
import {nearOf, spotLabel} from './nearView.ts';
import {placesOf, together, totals, type Place} from './places.ts';
import {EVERYWHERE} from './search.ts';
import {searchOf} from './showing.ts';
import {shrink} from './photos.ts';
import {notKept} from './visits.ts';
import {courthouse, secondBuilding, type CountyCode} from './ids.ts';
import {settled} from './store.ts';
import {updates} from './updates.ts';
import {backupFile, spreadsheetFile} from './files.ts';
import type {BackupActions, CardActions, FriendsActions, HeaderActions, MapActions, NearActions, PlanActions, SettingsActions, TripActions, UpdateActions} from './actions.ts';

const motion = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', find = (id: string) => document.getElementById(id);
const useShared = <K extends keyof State>(name: K): State[K] => useSyncExternalStore(shared.watch, () => shared.get()[name]);
const version = document.querySelector<HTMLMetaElement>('meta[name=app-version]')!.content;

const stopPicking = () => shared.aim(false);
const updateActions: UpdateActions = {checkForUpdate: updates.check, async reload() { note.finish(); await settled(); location.reload(); }};
const headerActions: HeaderActions = {stopPicking, openBackup: () => openMenu('zip'), reload: updateActions.reload};
function TallyPart() {
  const counties = useShared('counties'), visits = useShared('visits'), friends = useShared('friends'), goal = useShared('goal'), lastBackup = useShared('lastBackup');
  const n = useMemo(() => totals({counties, visits, friends, goal}), [counties, visits, friends, goal]), loose = useMemo(() => notKept(visits, lastBackup), [visits, lastBackup]), all = together({goal, friends});
  return <>
    <Tally picking={useShared('picking')} trouble={useShared('trouble')} ready={useShared('ready')} update={useShared('update')} loose={loose} seen={n.goal} together={all} actions={headerActions}/>
    {friends.size > 0 && <Goal mine={n.mine} together={n.together} shared={all} onGoal={shared.setGoal}/>}
  </>;
}
const mapActions: MapActions = {open: id => shared.openCounty(id, 'map'), startAt: spot => shared.moveNear({on: true, ...spot, label: spotLabel(shared.get().towns, spot), gps: false, setAt: ''}), stopPicking};
function MapPart() {
  const counties = useShared('counties'), places = usePlaces(), search = useSearch(places), open = useShared('open'), picking = useShared('picking'), fit = useShared('fit');
  return <div className={picking ? 'map picking' : 'map'}><Safe part="The map">{counties.length > 0 ? <OhioMap {...{counties, places, open, picking, fit}} search={picking ? EVERYWHERE : search} actions={mapActions}/> : <svg id="map"/>}</Safe></div>;
}

const openFromList = (id: CountyCode) => shared.openCounty(id, 'list');
function usePlaces() {
  const counties = useShared('counties'), visits = useShared('visits'), friends = useShared('friends'), goal = useShared('goal');
  return useMemo(() => placesOf({counties, visits, friends, goal}), [counties, visits, friends, goal]);
}
function useSearch(places: Place[]) {
  const showing = useShared('showing'), near = useShared('near'), trips = useShared('trips'), savedTrips = useShared('savedTrips'); return useMemo(() => searchOf({showing, near, trips, savedTrips}, places), [showing, near, trips, savedTrips, places]);
}
function ListPart() { const places = usePlaces(), search = useSearch(places); return <List places={places} search={search} ready={useShared('ready')} onOpen={openFromList}/>; }

const {merge, rename, remove, restore, backedUp, useMapsApp} = shared, finishTyping = () => { note.finish(); };
const menuActions: BackupActions & FriendsActions & SettingsActions & PlanActions & UpdateActions = {
  ...updateActions,
  plan: () => tripActions.choose(),
  finishTyping, merge, rename, remove, restore, backedUp, useMapsApp,
  async backup() { await settled(); return backupFile(shared.get()); },   // after anything still being saved, so a visit that doesn't fit is not in it
  spreadsheet: () => spreadsheetFile(shared.get()),
};
function MenuPart() {
  const visits = useShared('visits'), friends = useShared('friends'), lastBackup = useShared('lastBackup');
  const pals = useMemo(() => [...friends.values()], [friends]), changed = useMemo(() => notKept(visits, lastBackup), [visits, lastBackup]);
  return <Menu visits={visits.size} changed={changed} lastBackup={lastBackup} ready={useShared('ready')} me={useShared('me')} friends={pals} mapsApp={useShared('mapsApp')} version={version} update={useShared('update')} canPlan={useShared('trips').length + useShared('savedTrips').size > 0} actions={menuActions}/>;
}

const nearActions: NearActions = {nearNow: () => nearOf(shared.get()), move: shared.moveNear, aim: shared.aim};
function NearPart() {
  const places = usePlaces(), showing = useShared('showing'), reach = useShared('near'), near = useMemo(() => nearOf({showing, near: reach}), [showing, reach]), towns = useShared('towns'), picking = useShared('picking'), ready = useShared('ready');
  return places.length > 0 && <NearMe near={near} places={places} towns={towns} picking={picking} ready={ready} actions={nearActions}/>;
}

// A tap that changes what the panel shows also moves the page and the focus to it. Opening the app with a trip on doesn't.
const showTripPanel = () => { find('trip')?.focus({preventScroll: true}); find('trip')?.scrollIntoView({behavior: motion()}); };
const tripActions: TripActions = {
  openNow() { const {showing} = shared.get(); return showing.what === 'trip' ? showing : null; },
  choose() { flushSync(shared.planTrip); showTripPanel(); },
  open(id) { flushSync(() => shared.openTrip(id)); find('trip')?.focus({preventScroll: true}); scrollTo({top: 0, behavior: motion()}); },   // up to the map, where the loop is
  close() { flushSync(shared.closeTrip); find('nearon')?.focus({preventScroll: true}); },   // the button that was tapped is gone
  startAt: shared.startTripAt, see: openFromList,
  async save(name) { const why = await shared.saveTrip(name); if (!why) find('trip')?.focus({preventScroll: true}); return why; },   // the form it was in goes away
  rename: shared.renameTrip,
  async remove(id) { const why = await shared.removeTrip(id); if (!why && shared.get().showing.what === 'trips') showTripPanel(); return why; },
};
function TripPart() {
  const places = usePlaces(), showing = useShared('showing');
  return <Trips trips={useShared('trips')} savedTrips={useShared('savedTrips')} open={showing.what === 'trip' ? showing : null} places={places} counties={useShared('counties')} mapsApp={useShared('mapsApp')} ready={useShared('ready')} actions={tripActions}/>;
}
const NearPanel = () => <div id="near"><Safe part="Near me"><NearPart/></Safe></div>, TripPanel = () => <Safe part="Trips"><TripPart/></Safe>;
const PANELS: Record<Showing['what'], () => ReactNode> = {ohio: NearPanel, near: NearPanel, trips: TripPanel, trip: TripPanel};   // ohio: the panel is only the button that turns near me on
function AboveList() { const Panel = PANELS[useShared('showing').what]; return <Panel/>; }

function closeCard() {   // back to the row it was opened from
  const {open} = shared.get(); shared.closeCounty(); if (open?.from === 'list') document.querySelector<HTMLElement>(`#rows [data-f="${open.id}"]`)?.focus({preventScroll: true});
}
const cardActions: CardActions = {
  finishTyping, useMapsApp, save: shared.saveVisit, typeNote: note.type, leaveNote: () => { note.leave(); }, close: closeCard,
  visitNow(id) { note.finish(); return shared.get().visits.get(id) ?? null; },
  addPhotos(id, files) { note.finish(); return shared.addPhotos(id, files, shrink); },
};
function CardPart() {
  const open = useShared('open'), byCode = useShared('byCode'), visits = useShared('visits'), friends = useShared('friends'), adding = useShared('adding'), places = usePlaces(), search = useSearch(places), place = places.find(p => p.id === open?.id);
  const mapsApp = useShared('mapsApp'), ready = useShared('ready'), trouble = useShared('trouble'), pals = useMemo(() => [...friends.values()], [friends]);
  const county = open && byCode.get(open.id); if (!county) return null; const here = courthouse(county.fips);
  return <Card key={open.n} county={county} from={open.from} visit={visits.get(here) ?? null} second={visits.get(secondBuilding(county.fips)) ?? null} adding={adding.get(here) ?? 0} fact={place ? search.fact(place) : ''} friends={pals} mapsApp={mapsApp} ready={ready} trouble={trouble} actions={cardActions}/>;
}

function useMapInView() {   // moves the page, once everything has been drawn
  const open = useShared('open'), picking = useShared('picking'), go = (top: number) => scrollBy({top, behavior: motion()});
  useEffect(() => { if (picking) go(-scrollY); }, [picking]);   // up to the map, for the tap that is waited for
  useEffect(() => {   // on a phone the card comes up over the page, so the county that was tapped may need to move up
    if (open?.from !== 'map' || innerWidth >= 860) return; const edge = (id: string) => find(id)?.getBoundingClientRect(), over = (edge('pick')?.bottom ?? 0) + 12 - (edge('card')?.top ?? 0);
    if (over > 0) go(over);
  }, [open]);
}
function App() {
  useMapInView();
  return <>
    <InstallHint/>
    <main>
      <section className="top" aria-label="Map">
        <header><h1>Ohio courthouses</h1><div id="menu"><Safe part="The menu"><MenuPart/></Safe></div></header>
        <Safe part="The count"><TallyPart/></Safe>
        <MapPart/>
      </section>
      <section className="list" aria-label="County list">
        <AboveList/>
        <div id="list"><Safe part="The list"><ListPart/></Safe></div>
      </section>
    </main>
    <Safe part="The card"><CardPart/></Safe>
  </>;
}
export function showScreens() { flushSync(() => createRoot(document.getElementById('screen')!).render(<App/>)); }   // drawn at once, so there is something to see while the map loads
