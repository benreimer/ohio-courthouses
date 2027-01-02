// The trip screens: all the trips, the form for a custom one, a few trips to pick one from, and the
// trip that is open. Each has a bar at the top that stays, with its name, an arrow to go back and
// an × that closes them all.
// The map is on an open trip, and on the form while a spot is picked on it.
import {useEffect, useMemo, useState} from 'react';
import {Bar} from './Bar.tsx';
import {newOnes} from './choicesView.ts';
import {CustomTrip} from './CustomTrip.tsx';
import {Note} from './Header.tsx';
import {pressing} from './headerView.ts';
import {WHOLE_LIST} from './listView.ts';
import {WORDS} from './listsView.ts';
import {ListPart, MapPart} from './MapAndList.tsx';
import {PickTrip} from './NewTrips.tsx';
import {OneTrip} from './OneTrip.tsx';
import {withCities} from './ohio.ts';
import {Safe} from './Safe.tsx';
import {noteActions, routeActions, tripActions} from './screenActions.ts';
import {TripList} from './TripList.tsx';
import {CUSTOM, sameEnds} from './route.ts';
import {savedTripOf, tripOf, tripsOn} from './trips.ts';
import {useOffer, usePlaces, useShared} from './useShared.ts';
import type {Showing, Trip} from './types.ts';

function NotePart() {
  const line = pressing({
    picking: useShared('picking'),
    trouble: useShared('trouble')?.text ?? '',
    ready: useShared('ready'),
    at: useOffer(),
    update: useShared('update'),
  });
  return <Note line={line} actions={noteActions} />;
}
function FormPart() {
  const towns = useShared('towns');
  const picking = useShared('picking');
  // the map comes and goes above it, so it starts from the top each time
  useEffect(() => {
    scrollTo(0, 0);
  }, [picking]);
  return (
    <CustomTrip
      route={useShared('route')}
      places={usePlaces()}
      towns={useMemo(() => withCities(towns), [towns])}
      picking={picking}
      ready={useShared('ready')}
      actions={routeActions}
    />
  );
}
// each trip that is opened starts with the whole list
function StopsPart() {
  const [look, setLook] = useState(WHOLE_LIST);
  return <ListPart look={look} onLook={setLook} />;
}

export function TripScreens() {
  const showing = useShared('showing');
  const picking = useShared('picking');
  const all = {
    trips: useShared('trips'),
    savedTrips: useShared('savedTrips'),
    custom: useShared('custom'),
  };
  const list = useShared('list');
  const byId = useShared('byId');
  const sites = useShared('sites');
  const drives = useShared('drives');
  const mapsApp = useShared('mapsApp');
  const ready = useShared('ready');
  const places = usePlaces();
  const open = showing.what === 'trip' ? showing : null;
  const trip = open && tripOf(all, open.id);
  const form = showing.what === 'route';
  const choices = useShared('choices');
  const picks = showing.what === 'choices' ? choices : null;
  const route = useShared('route');
  const madeFrom = trip?.id === CUSTOM && !!trip.way && sameEnds(route, trip.way);
  // at: what was on the screen when it was said. Moving on clears it
  const [said, setSaid] = useState<{text: string; at: Showing | null}>({text: '', at: null});
  const say = (text: string) => setSaid({text, at: tripActions.showingNow()});
  const common = {places, ready, say, actions: tripActions, savedTrips: all.savedTrips};
  const on = <T extends Trip>(trips: readonly T[]) => tripsOn(list, trips, byId);
  const mapped = !!trip || (form && !!picking);
  return (
    <main id="trip" className={mapped ? 'mapped' : undefined} aria-label="Trips" tabIndex={-1}>
      <Bar
        title={trip ? trip.name : form ? 'Custom trip' : picks ? newOnes(WORDS[list]) : 'Trips'}
        closeId="tripoff"
        onClose={tripActions.close}
        onBack={trip || form || picks ? tripActions.back : undefined}
      />
      <NotePart />
      {mapped && (
        <section className="top" aria-label="Map">
          <MapPart />
        </section>
      )}
      <section className="list" aria-label={trip ? 'Stops' : undefined}>
        <Safe part="Trips">
          <p id="tripsaid" role="status">
            {said.at === showing && said.text}
          </p>
          {trip ? (
            <OneTrip
              key={trip.id}
              {...common}
              trip={trip}
              own={savedTripOf(all, trip.id)}
              from={open.from}
              road={madeFrom ? route.road : null}
              sites={sites}
              drives={drives}
              mapsApp={mapsApp}
            />
          ) : form ? (
            <FormPart />
          ) : picks ? (
            <PickTrip choices={picks} places={places} actions={tripActions} />
          ) : (
            <TripList
              {...common}
              mine={on([...all.savedTrips.values()])}
              trips={on(all.trips)}
              custom={on(all.custom ? [all.custom] : [])[0] ?? null}
            />
          )}
        </Safe>
        {trip && <StopsPart />}
      </section>
    </main>
  );
}
