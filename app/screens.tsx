// The whole screen, and the one place React starts. Each part reads what it needs from the shared data, and is drawn again only when that changes.
import {useEffect, useMemo, useSyncExternalStore} from 'react';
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
import {shared, type State} from './state.ts';
import {note} from './note.ts';
import {milesTo, nearing, placesOf, together, totals} from './places.ts';
import {backLine} from './tripView.ts';
import {shrink} from './photos.ts';
import {notKept} from './logic.ts';
import {courthouse, secondBuilding, type CountyCode} from './ids.ts';
import {settled} from './store.ts';
import {backupFile, spreadsheetFile} from './files.ts';
import type {BackupActions, CardActions, FriendsActions, HeaderActions, MapActions, NearActions, PlanActions, SettingsActions, TripActions} from './actions.ts';

const motion = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', find = (id: string) => document.getElementById(id);
const useShared = <K extends keyof State>(name: K): State[K] => useSyncExternalStore(shared.watch, () => shared.get()[name]);
const version = document.querySelector<HTMLMetaElement>('meta[name=app-version]')!.content;

const stopPicking = () => shared.aim(false);
const headerActions: HeaderActions = {stopPicking, openBackup: () => openMenu('zip'), async reload() { note.finish(); await settled(); location.reload(); }};
function TallyPart() {
  const counties = useShared('counties'), visits = useShared('visits'), friends = useShared('friends'), goal = useShared('goal'), lastBackup = useShared('lastBackup');
  const n = useMemo(() => totals({counties, visits, friends, goal}), [counties, visits, friends, goal]), loose = useMemo(() => notKept(visits, lastBackup), [visits, lastBackup]), all = together({goal, friends});
  return <>
    <Tally picking={useShared('picking')} trouble={useShared('trouble')} ready={useShared('ready')} update={useShared('update')} loose={loose} seen={n.goal} together={all} actions={headerActions}/>
    {friends.size > 0 && <Goal mine={n.mine} together={n.together} shared={all} onGoal={shared.setGoal}/>}
  </>;
}
const mapActions: MapActions = {open: id => shared.openCounty(id, 'map'), startAt: spot => shared.moveNear({on: true, ...spot, gps: false, setAt: ''}), stopPicking};
function MapPart() {
  const counties = useShared('counties'), places = usePlaces(), towns = useShared('towns'), near = useShared('near'), open = useShared('open'), picking = useShared('picking'), fit = useShared('fit');
  return <div className={picking ? 'map picking' : 'map'}><Safe part="The map">{counties.length > 0 ? <OhioMap {...{counties, places, towns, near, open, picking, fit}} actions={mapActions}/> : <svg id="map"/>}</Safe></div>;
}

const openFromList = (id: CountyCode) => shared.openCounty(id, 'list');
function usePlaces() {
  const counties = useShared('counties'), visits = useShared('visits'), friends = useShared('friends'), goal = useShared('goal'), near = useShared('near'), trips = useShared('trips'), trip = useShared('trip');
  return useMemo(() => placesOf({counties, visits, friends, goal, near, trips, trip}), [counties, visits, friends, goal, near, trips, trip]);
}
function ListPart() {
  const places = usePlaces(), near = useShared('near'), trip = useShared('trip'), ready = useShared('ready'), after = useMemo(() => backLine(places), [places]);
  return <List places={places} within={nearing(near) ? near.miles : null} trip={!!trip} after={after} ready={ready} onOpen={openFromList}/>;
}

const {merge, rename, remove, restore, backedUp, useMapsApp} = shared, finishTyping = () => { note.finish(); };
const menuActions: BackupActions & FriendsActions & SettingsActions & PlanActions = {
  plan: () => tripActions.choose(),
  finishTyping, merge, rename, remove, restore, backedUp, useMapsApp,
  async backup() { await settled(); return backupFile(shared.get()); },   // after anything still being saved, so a visit that doesn't fit is not in it
  spreadsheet: () => spreadsheetFile(shared.get()),
};
function MenuPart() {
  const visits = useShared('visits'), friends = useShared('friends'), lastBackup = useShared('lastBackup');
  const pals = useMemo(() => [...friends.values()], [friends]), changed = useMemo(() => notKept(visits, lastBackup), [visits, lastBackup]);
  return <Menu visits={visits.size} changed={changed} lastBackup={lastBackup} ready={useShared('ready')} me={useShared('me')} friends={pals} mapsApp={useShared('mapsApp')} version={version} canPlan={useShared('trips').length > 0} actions={menuActions}/>;
}

const nearActions: NearActions = {nearNow: () => shared.get().near, move: shared.moveNear, aim: shared.aim};
function NearPart() {
  const places = usePlaces(), near = useShared('near'), towns = useShared('towns'), picking = useShared('picking'), ready = useShared('ready');
  return places.length > 0 && <NearMe near={near} places={places} towns={towns} picking={picking} ready={ready} actions={nearActions}/>;
}

// A tap that changes what the panel shows also moves the page and the focus to it. Opening the app with a trip on doesn't.
const tripActions: TripActions = {
  choose() { flushSync(shared.planTrip); find('trip')?.focus({preventScroll: true}); find('trip')?.scrollIntoView({behavior: motion()}); },
  open(id) { flushSync(() => shared.openTrip(id)); find('trip')?.focus({preventScroll: true}); scrollTo({top: 0, behavior: motion()}); },   // up to the map, where the loop is
  close() { flushSync(shared.closeTrip); find('nearon')?.focus({preventScroll: true}); },   // the button that was tapped is gone
  startAt: shared.startTripAt, see: openFromList,
};
function TripPart() {
  const places = usePlaces();
  return <Trips trips={useShared('trips')} open={useShared('trip')} places={places} counties={useShared('counties')} mapsApp={useShared('mapsApp')} ready={useShared('ready')} actions={tripActions}/>;
}
function AboveList() {   // near me and trips share one place, and are never on together
  const planning = useShared('planning'), trip = useShared('trip');
  return planning || trip ? <Safe part="Trips"><TripPart/></Safe> : <div id="near"><Safe part="Near me"><NearPart/></Safe></div>;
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
  const county = open && byCode.get(open.id); if (!county) return null; const here = courthouse(county.fips);
  return <Card key={open.n} county={county} from={open.from} visit={visits.get(here) ?? null} second={visits.get(secondBuilding(county.fips)) ?? null} adding={adding.get(here) ?? 0} miles={milesTo(near, county)} start={near.label ?? ''} friends={pals} mapsApp={mapsApp} ready={ready} trouble={trouble} actions={cardActions}/>;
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
