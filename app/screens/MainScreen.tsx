// The main screen: the count and the menu, the whole map, near me, and the list of places.
import {useEffect, useMemo, useState} from 'react';
import {drivesNotKept} from '../trips/drives.ts';
import {byName} from '../friends/friends.ts';
import {Goal, Tally} from './Header.tsx';
import {keyOf} from './headerView.ts';
import {entryOf, shapeOf} from '../places/lists.ts';
import {ListPart, MapPart} from './MapAndList.tsx';
import {Menu} from './Menu.tsx';
import {NearMe} from '../near/NearMe.tsx';
import {NumbersPanel} from '../numbers/NumbersPanel.tsx';
import {nearOf} from '../near/nearView.ts';
import {shownFriends, together, totals} from '../places/places.ts';
import {Safe} from '../ui/Safe.tsx';
import {tripsNotKept} from '../trips/savedTrips.ts';
import {
  headerActions,
  listActions,
  menuActions,
  milesActions,
  motion,
  nearActions,
} from './screenActions.ts';
import {shared} from '../state/state.ts';
import {notKept} from '../places/visits.ts';
import {useOffer, usePlaces, useShared} from '../state/useShared.ts';
import {OHIO} from '../places/ohio.ts';
import {troubleSaid} from '../ui/troubleView.ts';
import type {NumbersActions} from './actions.ts';
import type {ListProps} from '../list/List.tsx';

const version = document.querySelector<HTMLMetaElement>('meta[name=app-version]')!.content;

function TallyPart({openNumbers}: NumbersActions) {
  const places = usePlaces();
  const list = useShared('list');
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
        list={list}
        all={places.length || OHIO.counties}
        picking={useShared('picking')}
        trouble={troubleSaid(trouble)}
        ready={useShared('ready')}
        at={useOffer()}
        update={useShared('update')}
        loose={loose}
        seen={n.goal}
        together={all}
        actions={headerActions}
        openNumbers={openNumbers}
      />
      {friends.size > 0 && (
        <Goal
          mine={n.mine}
          together={n.together}
          shared={all}
          friends={pals}
          showFriend={showFriend}
          keys={keys}
          shape={shapeOf(list)}
          onGoal={shared.setGoal}
          onShow={shared.showOnly}
        />
      )}
    </>
  );
}
function Title() {
  // which list it is isn't known until the visits have loaded
  const {title} = entryOf(useShared('list')).words;
  const ready = useShared('ready');
  const trouble = useShared('trouble');
  return (
    <h1>
      {ready || trouble ? (
        <button id="lists" aria-label={`${title}, choose another list`} onClick={listActions.pick}>
          {title}
          <svg viewBox="0 0 20 12" aria-hidden="true">
            <path d="M3 2l7 7 7-7" />
          </svg>
        </button>
      ) : (
        'Ohio'
      )}
    </h1>
  );
}
function MenuPart({openNumbers}: NumbersActions) {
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
  const drives = useShared('drives');
  return (
    <Menu
      visits={visits.size}
      trips={savedTrips.size}
      changed={changed}
      tripsLeft={tripsNotKept({savedTrips, tripsBackup})}
      drives={drives.size}
      drivesLeft={drivesNotKept({drives, restored, lastBackup})}
      lastBackup={lastBackup}
      ready={useShared('ready')}
      me={useShared('me')}
      friends={pals}
      mapsApp={useShared('mapsApp')}
      checkIn={useShared('checkIn')}
      version={version}
      update={useShared('update')}
      canPlan={useShared('sites').length > 0}
      actions={menuActions}
      openNumbers={openNumbers}
    />
  );
}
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

export function MainScreen(look: Pick<ListProps, 'look' | 'onLook'>) {
  const picking = useShared('picking');
  const [numbers, setNumbers] = useState(false);
  const openNumbers = () => setNumbers(true);
  // up to the map, for the tap that is waited for
  useEffect(() => {
    if (picking) scrollTo({top: 0, behavior: motion()});
  }, [picking]);
  return (
    <main>
      <section className="top" aria-label="Map">
        <header>
          <Title />
          <div id="menu">
            <Safe part="The menu">
              <MenuPart openNumbers={openNumbers} />
            </Safe>
          </div>
        </header>
        <Safe part="The count">
          <TallyPart openNumbers={openNumbers} />
        </Safe>
        <MapPart />
      </section>
      <section className="list" aria-label={entryOf(useShared('list')).words.title}>
        <div id="near">
          <Safe part="Near me">
            <NearPart />
          </Safe>
        </div>
        <ListPart {...look} />
      </section>
      {numbers && <NumbersPanel actions={milesActions} onClose={() => setNumbers(false)} />}
    </main>
  );
}
