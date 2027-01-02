// What is on the screen: the start screen, the main one or a trip screen, with the card of a place
// over it. This is also the one place React starts. StartScreen.tsx, MainScreen.tsx and
// TripScreens.tsx lay out the three.
import {useEffect, useMemo, useState} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {newBadges} from '../numbers/badges.ts';
import {Card} from '../card/Card.tsx';
import {troubleHere} from '../card/cardView.ts';
import {InstallHint} from './Header.tsx';
import {LASTS} from '../near/checkIn.ts';
import {secondBuilding} from '../shared/ids.ts';
import {COURTHOUSES} from '../places/entries.ts';
import {listed} from '../places/lists.ts';
import {WHOLE_LIST} from '../list/listView.ts';
import {MainScreen} from './MainScreen.tsx';
import {Safe} from '../ui/Safe.tsx';
import {StartScreen} from './StartScreen.tsx';
import {cardActions, motion, watchForCheckIn} from './screenActions.ts';
import {onTrips} from '../trips/trips.ts';
import {TripScreens} from './TripScreens.tsx';
import {useComingBack} from '../ui/useComingBack.ts';
import {usePlaces, useSearch, useShared} from '../state/useShared.ts';

function CardPart() {
  const open = useShared('open');
  const byId = useShared('byId');
  const visits = useShared('visits');
  const friends = useShared('friends');
  const adding = useShared('adding');
  const places = usePlaces();
  const search = useSearch(places);
  const place = places.find(p => p.id === open?.id);
  const mapsApp = useShared('mapsApp');
  const ready = useShared('ready');
  const sites = useShared('sites');
  const trips = useShared('trips');
  const trouble = useShared('trouble');
  const pals = useMemo(() => [...friends.values()], [friends]);
  const earned = useMemo(
    () => (open ? newBadges({sites, trips, visits}, open.had) : []),
    [sites, trips, visits, open],
  );
  const site = open && byId.get(open.id);
  if (!site) return null;
  return (
    <Card
      key={open.n}
      site={site}
      from={open.from}
      visit={visits.get(site.id) ?? null}
      second={visits.get(secondBuilding(site.id)) ?? null}
      adding={adding.get(site.id) ?? 0}
      fact={place ? search.fact(place) : ''}
      earned={earned}
      total={listed(sites, COURTHOUSES).length}
      friends={pals}
      mapsApp={mapsApp}
      ready={ready}
      trouble={troubleHere(trouble, site.id, ready)}
      actions={cardActions}
    />
  );
}

function usePickInView() {
  // on a phone the card comes up over the page, so what was tapped on the map may need to move up
  const open = useShared('open');
  useEffect(() => {
    if (open?.from !== 'map' || innerWidth >= 860) return;
    const edge = (id: string) => document.getElementById(id)?.getBoundingClientRect();
    const over = (edge('pick')?.bottom ?? 0) + 12 - (edge('card')?.top ?? 0);
    if (over > 0) scrollBy({top: over, behavior: motion()});
  }, [open]);
}
function useCheckIn() {
  // looks for the phone if the offer to check in is on, and ends an offer that has been there long
  useComingBack(useShared('ready'), watchForCheckIn.back);
  const here = useShared('here');
  useEffect(() => {
    if (!here) return;
    const end = setTimeout(watchForCheckIn.end, LASTS);
    return () => clearTimeout(end);
  }, [here]);
}
function App() {
  usePickInView();
  useCheckIn();
  // the search and the tab of the main list are still there after a look at the trips. Another
  // list starts over
  const [look, setLook] = useState(WHOLE_LIST);
  const showing = useShared('showing');
  return (
    <>
      <InstallHint />
      {showing.what === 'start' ? (
        <StartScreen />
      ) : onTrips(showing) ? (
        <TripScreens />
      ) : (
        <MainScreen look={look} onLook={setLook} />
      )}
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
