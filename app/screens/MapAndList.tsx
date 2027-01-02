// The map and the list of places, for the main screen and an open trip alike. The search that
// goes with what is showing decides what is on them.
import {MapCredit} from '../ui/Credits.tsx';
import {useState} from 'react';
import {OhioMap} from '../map/OhioMap.tsx';
import {List, type ListProps} from '../list/List.tsx';
import {Safe} from '../ui/Safe.tsx';
import {mapActions, openFromList} from './screenActions.ts';
import {EVERYWHERE} from '../places/search.ts';
import {WhichPlace} from '../map/WhichPlace.tsx';
import type {PlaceId} from '../shared/ids.ts';
import {usePlaces, useSearch, useShared} from '../state/useShared.ts';

export function MapPart() {
  const counties = useShared('counties');
  const places = usePlaces();
  const search = useSearch(places);
  const open = useShared('open');
  const picking = useShared('picking');
  const fit = useShared('fit');
  const {stops, road} = search.map;
  const [among, choose] = useState<PlaceId[]>([]); // a tap could have meant any of these
  return (
    <>
      <div className={picking ? 'map picking' : 'map'}>
        <Safe part="The map">
          {counties.length > 0 ? (
            <OhioMap
              {...{counties, places, open, fit}}
              picking={!!picking}
              search={picking === 'near' ? EVERYWHERE : search}
              actions={{...mapActions, choose}}
            />
          ) : (
            <svg id="map" />
          )}
        </Safe>
      </div>
      {(stops.length > 0 || road.length > 0) && <MapCredit />}
      {among.length > 0 && (
        <WhichPlace
          places={among.flatMap(id => places.find(p => p.id === id) ?? [])}
          onPick={id => {
            choose([]);
            mapActions.open(id);
          }}
          onClose={() => choose([])}
        />
      )}
    </>
  );
}
export function ListPart(look: Pick<ListProps, 'look' | 'onLook'>) {
  const places = usePlaces();
  const search = useSearch(places);
  const ready = useShared('ready');
  return (
    <div id="list">
      <Safe part="The list">
        <List {...look} {...{places, search, ready}} onOpen={openFromList} />
      </Safe>
    </div>
  );
}
