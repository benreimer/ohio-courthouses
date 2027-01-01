// The main screen: the count and the menu, the whole map, near me, and the list of counties.
import {useEffect, useMemo} from 'react';
import {byName} from './friends.ts';
import {Goal, Tally} from './Header.tsx';
import {keyOf} from './headerView.ts';
import {ListPart, MapPart} from './MapAndList.tsx';
import {Menu} from './Menu.tsx';
import {NearMe} from './NearMe.tsx';
import {nearOf} from './nearView.ts';
import {shownFriends, together, totals} from './places.ts';
import {Safe} from './Safe.tsx';
import {tripsNotKept} from './savedTrips.ts';
import {headerActions, menuActions, motion, nearActions} from './screenActions.ts';
import {shared} from './state.ts';
import {notKept} from './visits.ts';
import {useOffer, usePlaces, useShared} from './useShared.ts';
import type {ListProps} from './List.tsx';

const version = document.querySelector<HTMLMetaElement>('meta[name=app-version]')!.content;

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
        at={useOffer()}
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
      checkIn={useShared('checkIn')}
      version={version}
      update={useShared('update')}
      canPlan={useShared('counties').length > 0}
      actions={menuActions}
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
  // up to the map, for the tap that is waited for
  useEffect(() => {
    if (picking) scrollTo({top: 0, behavior: motion()});
  }, [picking]);
  return (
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
        <div id="near">
          <Safe part="Near me">
            <NearPart />
          </Safe>
        </div>
        <ListPart {...look} />
      </section>
    </main>
  );
}
