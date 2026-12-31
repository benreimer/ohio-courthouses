// The whole screen, and the one place React starts. Each part reads what it needs from the shared
// data, and is drawn again only when that changes.
import {useEffect, useMemo, useSyncExternalStore, type ReactNode} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {Card} from './Card.tsx';
import {CustomTrip} from './CustomTrip.tsx';
import {Goal, InstallHint, Tally} from './Header.tsx';
import {keyOf} from './headerView.ts';
import {byName} from './friends.ts';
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
import {placesOf, shownFriends, together, totals, type Place} from './places.ts';
import {findRoad} from './roads.ts';
import {customTrip, onTheWay, spotEnd} from './routes.ts';
import {tripName} from './routeView.ts';
import {EVERYWHERE} from './search.ts';
import {searchOf} from './showing.ts';
import {shrink} from './photos.ts';
import {troubleHere} from './cardView.ts';
import {notKept} from './visits.ts';
import {tripsNotKept} from './savedTrips.ts';
import {courthouse, secondBuilding, type CountyCode} from './ids.ts';
import {withCities} from './ohio.ts';
import {settled} from './store.ts';
import {updates} from './updates.ts';
import {backupFile, spreadsheetFile} from './files.ts';
import type {
  BackupActions,
  CardActions,
  FriendsActions,
  HeaderActions,
  MapActions,
  NearActions,
  PlanActions,
  RouteActions,
  SettingsActions,
  TripActions,
  UpdateActions,
} from './actions.ts';

const motion = () => (matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth');
const find = (id: string) => document.getElementById(id);
const useShared = <K extends keyof State>(name: K): State[K] =>
  useSyncExternalStore(shared.watch, () => shared.get()[name]);
const version = document.querySelector<HTMLMetaElement>('meta[name=app-version]')!.content;

const stopPicking = () => shared.aim('');
const updateActions: UpdateActions = {
  checkForUpdate: updates.check,
  async reload() {
    note.finish();
    await settled();
    location.reload();
  },
};
const headerActions: HeaderActions = {
  stopPicking,
  openBackup: () => openMenu('zip'),
  reload: updateActions.reload,
};
function TallyPart() {
  const places = usePlaces();
  const visits = useShared('visits');
  const friends = useShared('friends');
  const showFriend = useShared('showFriend');
  const goal = useShared('goal');
  const lastBackup = useShared('lastBackup');
  const restored = useShared('restored');
  const trouble = useShared('trouble');
  const n = useMemo(() => totals(places), [places]);
  const pals = useMemo(() => byName([...friends.values()]), [friends]);
  const keys = useMemo(
    () => keyOf(places, byName(shownFriends({friends, showFriend}))),
    [places, friends, showFriend],
  );
  const loose = useMemo(
    () => notKept({visits, restored, lastBackup}),
    [visits, restored, lastBackup],
  );
  const all = together({goal, friends, showFriend});
  return (
    <>
      <Tally
        picking={useShared('picking')}
        trouble={trouble?.text ?? ''}
        ready={useShared('ready')}
        update={useShared('update')}
        loose={loose}
        seen={n.goal}
        together={all}
        actions={headerActions}
      />
      {friends.size > 0 && (
        <Goal
          mine={n.mine}
          together={n.together}
          shared={all}
          friends={pals}
          showFriend={showFriend}
          keys={keys}
          onGoal={shared.setGoal}
          onShow={shared.showOnly}
        />
      )}
    </>
  );
}
const mapActions: MapActions = {
  open: id => shared.openCounty(id, 'map'),
  startAt(spot) {
    const {picking, towns} = shared.get();
    if (picking === 'from' || picking === 'to')
      shared.moveRoute({[picking]: spotEnd(withCities(towns), spot)});
    else
      shared.moveNear({
        on: true,
        ...spot,
        label: spotLabel(towns, spot),
        gps: false,
        setAt: '',
      });
  },
  stopPicking,
};
function MapPart() {
  const counties = useShared('counties');
  const places = usePlaces();
  const search = useSearch(places);
  const open = useShared('open');
  const picking = useShared('picking');
  const fit = useShared('fit');
  return (
    <div className={picking ? 'map picking' : 'map'}>
      <Safe part="The map">
        {counties.length > 0 ? (
          <OhioMap
            {...{counties, places, open, fit}}
            picking={!!picking}
            search={picking ? EVERYWHERE : search}
            actions={mapActions}
          />
        ) : (
          <svg id="map" />
        )}
      </Safe>
    </div>
  );
}

const openFromList = (id: CountyCode) => shared.openCounty(id, 'list');
function usePlaces() {
  const counties = useShared('counties');
  const visits = useShared('visits');
  const friends = useShared('friends');
  const showFriend = useShared('showFriend');
  const goal = useShared('goal');
  return useMemo(
    () => placesOf({counties, visits, friends, showFriend, goal}),
    [counties, visits, friends, showFriend, goal],
  );
}
function useSearch(places: Place[]) {
  const showing = useShared('showing');
  const near = useShared('near');
  const route = useShared('route');
  const trips = useShared('trips');
  const savedTrips = useShared('savedTrips');
  const custom = useShared('custom');
  return useMemo(
    () => searchOf({showing, near, route, trips, savedTrips, custom}, places),
    [showing, near, route, trips, savedTrips, custom, places],
  );
}
function ListPart() {
  const places = usePlaces();
  const search = useSearch(places);
  return <List places={places} search={search} ready={useShared('ready')} onOpen={openFromList} />;
}

const {merge, edit, remove, restore, backedUp, useMapsApp} = shared;
const finishTyping = () => {
  note.finish();
};
const menuActions: BackupActions & FriendsActions & SettingsActions & PlanActions & UpdateActions =
  {
    ...updateActions,
    plan: () => tripActions.choose(),
    finishTyping,
    merge,
    edit,
    remove,
    restore,
    backedUp,
    useMapsApp,
    // after anything still being saved or restored, so a visit that doesn't fit is not in it
    backup: () => shared.atRest(() => backupFile(shared.get)),
    spreadsheet: () => spreadsheetFile(shared.get()),
  };
function MenuPart() {
  const visits = useShared('visits');
  const friends = useShared('friends');
  const lastBackup = useShared('lastBackup');
  const pals = useMemo(() => [...friends.values()], [friends]);
  const restored = useShared('restored');
  const changed = useMemo(
    () => notKept({visits, restored, lastBackup}),
    [visits, restored, lastBackup],
  );
  const savedTrips = useShared('savedTrips');
  const tripsBackup = useShared('tripsBackup');
  return (
    <Menu
      visits={visits.size}
      trips={savedTrips.size}
      changed={changed}
      tripsLeft={tripsNotKept({savedTrips, tripsBackup})}
      lastBackup={lastBackup}
      ready={useShared('ready')}
      me={useShared('me')}
      friends={pals}
      mapsApp={useShared('mapsApp')}
      version={version}
      update={useShared('update')}
      canPlan={useShared('counties').length > 0}
      actions={menuActions}
    />
  );
}

const nearActions: NearActions = {
  nearNow: () => nearOf(shared.get()),
  move: shared.moveNear,
  aim: on => shared.aim(on ? 'near' : ''),
};
function NearPart() {
  const places = usePlaces();
  const showing = useShared('showing');
  const reach = useShared('near');
  const near = useMemo(() => nearOf({showing, near: reach}), [showing, reach]);
  const towns = useShared('towns');
  const picking = useShared('picking');
  const ready = useShared('ready');
  return (
    places.length > 0 && (
      <NearMe
        near={near}
        places={places}
        towns={towns}
        picking={picking === 'near'}
        ready={ready}
        actions={nearActions}
      />
    )
  );
}

// A tap that changes what the panel shows also moves the page and the focus to it. Opening
// the app with a trip on doesn't.
const showTripPanel = () => {
  find('trip')?.focus({preventScroll: true});
  find('trip')?.scrollIntoView({behavior: motion()});
};
// up to the map, where its line is
const showTripOnMap = () => {
  find('trip')?.focus({preventScroll: true});
  scrollTo({top: 0, behavior: motion()});
};
const tripActions: TripActions = {
  openNow() {
    const {showing} = shared.get();
    return showing.what === 'trip' ? showing : null;
  },
  choose() {
    flushSync(shared.planTrip);
    showTripPanel();
  },
  open(id) {
    flushSync(() => shared.openTrip(id));
    showTripOnMap();
  },
  route(ends) {
    flushSync(() => shared.planRoute(ends));
    showTripPanel();
  },
  // the button that was tapped is gone
  close() {
    flushSync(shared.closeTrip);
    find('nearon')?.focus({preventScroll: true});
  },
  startAt: shared.startTripAt,
  see: openFromList,
  // the form it was in goes away
  async save(name) {
    const why = await shared.saveTrip(name);
    if (!why) find('trip')?.focus({preventScroll: true});
    return why;
  },
  forget() {
    flushSync(shared.startOver);
    showTripPanel();
  },
  rename: shared.renameTrip,
  async remove(id) {
    const why = await shared.removeTrip(id);
    if (!why && shared.get().showing.what === 'trips') showTripPanel();
    return why;
  },
};
function TripPart() {
  const places = usePlaces();
  const showing = useShared('showing');
  return (
    <Trips
      trips={useShared('trips')}
      savedTrips={useShared('savedTrips')}
      custom={useShared('custom')}
      open={showing.what === 'trip' ? showing : null}
      places={places}
      counties={useShared('counties')}
      mapsApp={useShared('mapsApp')}
      ready={useShared('ready')}
      actions={tripActions}
    />
  );
}
const routeActions: RouteActions = {
  routeNow: () => shared.get().route,
  move: shared.moveRoute,
  aim: shared.aim,
  async look() {
    const {from, to} = shared.get().route;
    if (!from || !to) return '';
    const road = await findRoad([from, to]);
    if (typeof road === 'string') return road;
    shared.foundRoad({from, to}, road);
    return '';
  },
  async make() {
    const {route, showing} = shared.get();
    const {from, to} = route;
    if (!from || !to) return '';
    const stops = onTheWay(route, placesOf(shared.get()));
    const at = stops.map(({at: [lat, lng]}) => ({lat, lng}));
    const drive = await findRoad([from, ...at, to]);
    if (typeof drive === 'string') return drive;
    // whoever changed the route or went elsewhere in the meantime no longer wants this one
    const now = shared.get();
    if (now.route !== route || now.showing !== showing) return '';
    const ends = {from, to};
    flushSync(() => shared.makeTrip(customTrip(ends, stops, drive, tripName(ends))));
    showTripOnMap();
    return '';
  },
  clear: shared.startOver,
  choose: tripActions.choose,
  close: tripActions.close,
};
function RoutePart() {
  const towns = useShared('towns');
  return (
    <CustomTrip
      route={useShared('route')}
      places={usePlaces()}
      towns={useMemo(() => withCities(towns), [towns])}
      picking={useShared('picking')}
      ready={useShared('ready')}
      actions={routeActions}
    />
  );
}
const NearPanel = () => (
  <div id="near">
    <Safe part="Near me">
      <NearPart />
    </Safe>
  </div>
);
const TripPanel = () => (
  <Safe part="Trips">
    <TripPart />
  </Safe>
);
const RoutePanel = () => (
  <Safe part="Custom trip">
    <RoutePart />
  </Safe>
);
// ohio: the panel is only the button that turns near me on
const PANELS: Record<Showing['what'], () => ReactNode> = {
  ohio: NearPanel,
  near: NearPanel,
  trips: TripPanel,
  route: RoutePanel,
  trip: TripPanel,
};
function AboveList() {
  const Panel = PANELS[useShared('showing').what];
  return <Panel />;
}

function closeCard() {
  // back to the row it was opened from
  const {open} = shared.get();
  shared.closeCounty();
  if (open?.from === 'list')
    document
      .querySelector<HTMLElement>(`#rows [data-f="${open.id}"]`)
      ?.focus({preventScroll: true});
}
const cardActions: CardActions = {
  finishTyping,
  useMapsApp,
  save: shared.saveVisit,
  typeNote: note.type,
  leaveNote: () => {
    note.leave();
  },
  close: closeCard,
  visitNow(id) {
    note.finish();
    return shared.get().visits.get(id) ?? null;
  },
  addPhotos(id, files) {
    note.finish();
    return shared.addPhotos(id, files, shrink);
  },
};
function CardPart() {
  const open = useShared('open');
  const byCode = useShared('byCode');
  const visits = useShared('visits');
  const friends = useShared('friends');
  const adding = useShared('adding');
  const places = usePlaces();
  const search = useSearch(places);
  const place = places.find(p => p.id === open?.id);
  const mapsApp = useShared('mapsApp');
  const ready = useShared('ready');
  const trouble = useShared('trouble');
  const pals = useMemo(() => [...friends.values()], [friends]);
  const county = open && byCode.get(open.id);
  if (!county) return null;
  const here = courthouse(county.fips);
  return (
    <Card
      key={open.n}
      county={county}
      from={open.from}
      visit={visits.get(here) ?? null}
      second={visits.get(secondBuilding(county.fips)) ?? null}
      adding={adding.get(here) ?? 0}
      fact={place ? search.fact(place) : ''}
      friends={pals}
      mapsApp={mapsApp}
      ready={ready}
      trouble={troubleHere(trouble, county.fips, ready)}
      actions={cardActions}
    />
  );
}

function useMapInView() {
  // moves the page, once everything has been drawn
  const open = useShared('open');
  const picking = useShared('picking');
  const go = (top: number) => scrollBy({top, behavior: motion()});
  // up to the map, for the tap that is waited for
  useEffect(() => {
    if (picking) go(-scrollY);
  }, [picking]);
  useEffect(() => {
    // on a phone the card comes up over the page, so the county that was tapped may need to move up
    if (open?.from !== 'map' || innerWidth >= 860) return;
    const edge = (id: string) => find(id)?.getBoundingClientRect();
    const over = (edge('pick')?.bottom ?? 0) + 12 - (edge('card')?.top ?? 0);
    if (over > 0) go(over);
  }, [open]);
}
function App() {
  useMapInView();
  return (
    <>
      <InstallHint />
      <main>
        <section className="top" aria-label="Map">
          <header>
            <h1>Ohio courthouses</h1>
            <div id="menu">
              <Safe part="The menu">
                <MenuPart />
              </Safe>
            </div>
          </header>
          <Safe part="The count">
            <TallyPart />
          </Safe>
          <MapPart />
        </section>
        <section className="list" aria-label="County list">
          <AboveList />
          <div id="list">
            <Safe part="The list">
              <ListPart />
            </Safe>
          </div>
        </section>
      </main>
      <Safe part="The card">
        <CardPart />
      </Safe>
    </>
  );
}
// drawn at once, so there is something to see while the map loads
export function showScreens() {
  flushSync(() => createRoot(document.getElementById('screen')!).render(<App />));
}
