// The map of Ohio: the base, with the layers on it from the bottom up. Each layer has a list of its
// own. mapItems.ts makes the lists, and what the search draws goes in between.
import {useCallback, useEffect, useMemo} from 'react';
import {
  chart,
  circle,
  fitted,
  inReach,
  onEdge,
  openPath,
  path,
  ringOf,
  roadEnd,
  type View,
  type XY,
} from './mapView.ts';
import {type PlaceId} from '../shared/ids.ts';
import {
  countyItems,
  laidOut,
  nameItems,
  placeItems,
  type NameItem,
  type PlaceItem,
} from './mapItems.ts';
import {isArea} from '../places/lists.ts';
import {MapBase} from './MapBase.tsx';
import {Counties, Picked, Stripes} from './CountyLayer.tsx';
import {Circle, EndMarks, Middle, RoadLine} from './LineLayer.tsx';
import {Dots, MARK, Marks, Stops, stopRoom} from './PlaceLayer.tsx';
import {FriendCounts, Names} from './NameLayer.tsx';
import {wordsOf} from '../places/listsView.ts';
import type {MapActions} from './mapActions.ts';
import type {County, Open} from '../shared/types.ts';
import type {Place} from '../places/places.ts';
import type {Search} from '../places/search.ts';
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
  // on a trip only its stops are at a spot, with their numbers
  const atSpots = useMemo(
    () => (loop.length ? onPlaces.filter(p => p.number) : onPlaces),
    [onPlaces, loop],
  );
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
  // A finger is wider than a mark, so a tap beside one asks what was meant: another mark that is
  // close, or the courthouse of the county. Anywhere else in a county is its courthouse, or the
  // other places in it if there are no courthouses on the map
  function tap(at: XY, on: SVGElement, u: number) {
    if (picking) {
      const [lat, lng] = ohio.toPlace(...at).map(n => +n.toFixed(4)) as [number, number];
      actions.startAt({lat, lng});
      return;
    }
    const {places: laid} = laidOut(atSpots, onNames, u, loop.length ? stopRoom(u) : MARK, H);
    const marks = laid.filter(p => p.mark);
    const close = inReach(marks, at, 24 / u).map(p => p.id);
    const inside = places.filter(p => p.in === on.dataset.f);
    const house = inside.filter(p => isArea(p.list));
    const county = (house.length || close.length ? house : inside).map(p => p.id);
    const meant = [...close, ...county];
    if (meant.length > 1) actions.choose(meant);
    else if (meant[0]) actions.open(meant[0]);
  }
  // The open place: a ring around its mark, or else the outline of its county. The stops of a trip
  // are numbers and not marks
  const chosen = onPlaces.find(p => p.id === open?.id);
  const code = places.find(p => p.id === open?.id)?.in;
  const ringed = chosen?.mark && !loop.length ? chosen.id : null;
  const area = ringed ? undefined : areas.find(a => a.id === code);
  const outline = area?.outline ?? '';
  const layers = useCallback(
    (u: number) => (
      <>
        <Stripes items={onCounties} u={u} />
        <Counties items={onCounties} />
        {!ringed && <Picked outline={outline} />}
        {start && <Circle outline={path(ring)} />}
        {track && <RoadLine line={track} />}
        {ends.length > 0 && <EndMarks ends={ends} u={u} />}
        <SpotLayer
          {...{u, H, ringed, start}}
          stops={loop.length > 0}
          places={atSpots}
          names={onNames}
        />
      </>
    ),
    [H, onCounties, atSpots, onNames, ringed, outline, ring, start, loop, ends, track],
  );
  return (
    <MapBase
      {...{H, fit, toSee}}
      aria-label={wordsOf(places).map}
      aim={area?.centre ?? chosen?.spot ?? null}
      onTap={tap}
    >
      {layers}
    </MapBase>
  );
}
// What is drawn at a spot, and the names on top: the stops of a trip, or else the dots, the marks
// and the numbers of friends, which make way for each other
type SpotLayerProps = {
  stops: boolean;
  places: readonly PlaceItem[];
  names: readonly NameItem[];
  ringed: PlaceId | null; // the one with a ring around its mark
  start: XY | null;
  u: number;
  H: number;
};
function SpotLayer({stops, places, names, ringed, start, u, H}: SpotLayerProps) {
  const room = stops ? stopRoom(u) : MARK;
  const laid = useMemo(() => laidOut(places, names, u, room, H), [places, names, u, room, H]);
  const marks = useMemo(() => laid.places.filter(p => p.mark), [laid]);
  const dots = useMemo(() => laid.places.filter(p => !p.mark), [laid]);
  const one = marks.find(p => p.id === ringed);
  return (
    <>
      {stops ? (
        <Stops items={laid.places} u={u} />
      ) : (
        <>
          <Dots items={dots} u={u} />
          {one && <Picked outline={ringOf(one.spot, 13 / u)} />}
          {marks.length > 0 && <Marks items={marks} u={u} />}
          <FriendCounts items={laid.counts} u={u} />
        </>
      )}
      {start && <Middle spot={start} u={u} />}
      <Names items={laid.names} u={u} start={start} />
    </>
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
