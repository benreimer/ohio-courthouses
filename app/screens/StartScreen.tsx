// The start screen: which list to look at, each with a small map and its count. It opens the first
// time, and after a tap on the title of the main screen.
import {useMemo} from 'react';
import {Counties, Stripes} from '../map/CountyLayer.tsx';
import {Note} from './Header.tsx';
import {pressing} from './headerView.ts';
import {listLines, SWITCH, WHICH} from '../places/listsView.ts';
import {countyItems, placeItems, spread} from '../map/mapItems.ts';
import {chart, W} from '../map/mapView.ts';
import {Marks, SMALL} from '../map/PlaceLayer.tsx';
import {totals} from '../places/places.ts';
import {listActions, noteActions} from './screenActions.ts';
import {EVERYWHERE} from '../places/search.ts';
import {useOffer, usePlacesByList, useShared} from '../state/useShared.ts';
import {troubleSaid} from '../ui/troubleView.ts';
import type {Chart} from '../map/mapView.ts';
import type {Place} from '../places/places.ts';
import type {County, ListId} from '../shared/types.ts';

const U = 118 / W; // as wide as index.html has it
// null if it can't be drawn. The main screen says so
function chartOf(counties: readonly County[]): Chart | null {
  try {
    return counties.length ? chart(counties) : null;
  } catch {
    return null;
  }
}
function SmallMap({ohio, places}: {ohio: Chart; places: Place[]}) {
  const counties = useMemo(() => countyItems(ohio.areas, places, EVERYWHERE), [ohio, places]);
  const marks = useMemo(
    () =>
      spread(
        placeItems(places, EVERYWHERE, ohio.toMap).filter(p => p.mark),
        U,
        SMALL,
        ohio.H,
      ),
    [ohio, places],
  );
  return (
    <svg viewBox={`0 0 ${W} ${ohio.H}`} aria-hidden="true">
      <Stripes items={counties} u={U} />
      <Counties items={counties} />
      <Marks items={marks} u={U} small />
    </svg>
  );
}

export function StartScreen() {
  const counties = useShared('counties');
  const ready = useShared('ready');
  const ohio = useMemo(() => chartOf(counties), [counties]);
  const byList = usePlacesByList();
  const on = (list: ListId) => byList.get(list) ?? [];
  const line = pressing({
    picking: '',
    trouble: troubleSaid(useShared('trouble')),
    ready,
    at: useOffer(),
    update: useShared('update'),
  });
  const lines = listLines(list =>
    ready ? {seen: totals(on(list)).goal, all: on(list).length} : null,
  );
  return (
    <main id="start" aria-labelledby="startwhat" tabIndex={-1}>
      <section>
        <Note line={line} actions={noteActions} />
        <h1 id="startwhat">{WHICH}</h1>
        <ul>
          {lines.map(({list, title, seen, of, left}) => (
            <li key={list}>
              <button id={`go-${list}`} onClick={() => listActions.choose(list)}>
                {ohio && <SmallMap ohio={ohio} places={on(list)} />}
                <span>
                  <b>{title}</b>
                  <strong>
                    {seen} <small>{of}</small>
                  </strong>
                  <i>{left}</i>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p>{SWITCH}</p>
      </section>
    </main>
  );
}
