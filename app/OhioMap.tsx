// The map of Ohio: the base, with the layers on it from the bottom up. Each layer has a list of its
// own. mapItems.ts makes the lists, and what the search draws goes in between.
import {useCallback, useEffect, useMemo} from 'react';
import {
  chart,
  circle,
  fitted,
  onEdge,
  openPath,
  path,
  roadEnd,
  type View,
  type XY,
} from './mapView.ts';
import {countyItems, nameItems, placeItems} from './mapItems.ts';
import {MapBase} from './MapBase.tsx';
import {Counties, Picked, Stripes} from './CountyLayer.tsx';
import {Circle, EndMarks, Middle, RoadLine} from './LineLayer.tsx';
import {Dots, Stops} from './PlaceLayer.tsx';
import {FriendCounts, Names} from './NameLayer.tsx';
import {courthouse} from './ids.ts';
import {OHIO} from './ohio.ts';
import type {MapActions} from './actions.ts';
import type {County, Open} from './types.ts';
import type {Place} from './places.ts';
import type {Search} from './search.ts';
export type MapProps = {
  counties: readonly County[];
  places: Place[];
  search: Search;
  open: Open | null;
  picking: boolean; // the next tap is the starting point
  fit: number; // when this changes, what the search draws is brought into view
  actions: MapActions;
};

export function OhioMap({counties, places, search, open, picking, fit, actions}: MapProps) {
  const ohio = useMemo(() => chart(counties), [counties]);
  const {H, areas, toMap} = ohio;
  const onCounties = useMemo(() => countyItems(areas, places, search), [areas, places, search]);
  const onPlaces = useMemo(() => placeItems(places, search, toMap), [places, search, toMap]);
  const onNames = useMemo(
    () => nameItems(areas, places, search, toMap),
    [areas, places, search, toMap],
  );
  const {ring, start, loop, along, ends, track} = useLines(search.map, ohio, places);
  useEscape(picking, actions);
  function toSee(scale: number): View {
    // the zoom buttons are in that corner, and would hide a number
    const room = 30 / scale; // for the letter beside each end
    const sides = ends.flatMap(({spot: [x, y]}): XY[] => [
      [x - room, y],
      [x + room, y],
    ]);
    const drawn = [...loop, ...along.map(p => onEdge(p, H))];
    // the ends alone are only there while another one is picked, from anywhere on the map
    return drawn.length > 1
      ? fitted([...drawn, ...sides], H, [53 / scale, 103 / scale])
      : fitted(ring, H);
  }
  function tap([x, y]: XY, on: SVGElement) {
    if (picking) {
      const [lat, lng] = ohio.toPlace(x, y).map(n => +n.toFixed(4)) as [number, number];
      actions.startAt({lat, lng});
      return;
    }
    const hit = areas.find(a => a.id === on.dataset.f);
    if (hit) actions.open(courthouse(hit.id));
  }
  // the county that the open place is in
  const code = places.find(p => p.id === open?.id)?.in;
  const chosen = areas.find(a => a.id === code);
  const outline = chosen?.outline ?? '';
  const layers = useCallback(
    (u: number) => (
      <>
        <Stripes items={onCounties} u={u} />
        <Counties items={onCounties} />
        <Picked outline={outline} />
        {start && <Circle outline={path(ring)} />}
        {track && <RoadLine line={track} />}
        {ends.length > 0 && <EndMarks ends={ends} u={u} />}
        {loop.length > 0 ? (
          <Stops items={onPlaces} u={u} />
        ) : (
          <>
            <Dots items={onPlaces} u={u} />
            <FriendCounts items={onNames} u={u} />
          </>
        )}
        {start && <Middle spot={start} u={u} />}
        <Names items={onNames} u={u} start={start} />
      </>
    ),
    [onCounties, onPlaces, onNames, outline, ring, start, loop, ends, track],
  );
  return (
    <MapBase
      {...{H, fit, toSee}}
      aria-label={`Map of Ohio's ${OHIO.counties} counties. The list below has the same counties.`}
      aim={chosen?.centre ?? null}
      onTap={tap}
    >
      {layers}
    </MapBase>
  );
}
function useLines(map: Search['map'], ohio: ReturnType<typeof chart>, places: Place[]) {
  // what the search draws, in units of the map
  const {circle: around, stops, road, marks} = map;
  const {H, toMap} = ohio;
  const ring = useMemo(() => (around ? circle(ohio, around) : []), [ohio, around]);
  const start = useMemo(() => around && toMap(around.lat, around.lng), [toMap, around]);
  const loop = useMemo(() => {
    const at = new Map(places.map(p => [p.id, p.at]));
    return stops.map(id => toMap(...at.get(id)!));
  }, [places, stops, toMap]);
  const along = useMemo(() => road.map(p => toMap(...p)), [toMap, road]);
  const ends = useMemo(
    () =>
      marks.map(({mark, at}) => {
        const from = mark === 'A' ? along : along.toReversed();
        return {mark, spot: roadEnd(toMap(...at), from, H)};
      }),
    [toMap, marks, along, H],
  );
  const track = useMemo(() => (along.length ? openPath(along) : path(loop)), [along, loop]);
  return {ring, start, loop, along, ends, track};
}
function useEscape(picking: boolean, actions: MapActions) {
  useEffect(() => {
    // heard before the card, because the card makes way when this starts
    if (!picking) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]'))
        return;
      e.preventDefault();
      actions.stopPicking();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [picking, actions]);
}
