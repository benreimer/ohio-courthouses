// What each layer of the map draws. A county is an area and a place is a spot. Both have a name,
// who has been there, and whether they are faint, and only places have visits. A county looks like
// its courthouse, so the two can never disagree.
// No screen in here, so tests/unit can check it directly.
import type {PlaceId} from '../shared/ids.ts';
import {isArea, shapeOf} from '../places/lists.ts';
import type {Shape} from '../places/entries.ts';
import type {Who} from './mapLook.ts';
import {apart, friendsSpot, namesFit, type Area, type Chart, type XY} from './mapView.ts';
import type {Place} from '../places/places.ts';
import type {Search} from '../places/search.ts';

type Item = {who: Who; faint: boolean};
export type CountyItem = Area & Item;
// mark: the shape of its own mark, whatever the search draws, or null if its county fills in for
// that. number: of a stop, in place of a dot. next: the stop that stands out
export type PlaceItem = {
  id: PlaceId;
  spot: XY;
  who: Who;
  been: boolean; // counts toward the goal
  mark: Shape | null;
  faint: boolean;
  dotted: boolean;
  number: string;
  next: boolean;
};
// A county's name, with what it has to make way for. stands: what is drawn in the county at a spot
// of its own, which is its marks, and the dot or the number of its courthouse. friends: how many
// have been to the courthouse, if it is several
export type NameItem = Pick<Area, 'id' | 'name' | 'middle'> &
  Item & {spot: XY; dotted: boolean; number: boolean; friends: string; stands: readonly PlaceId[]};
// above: the spot it goes above, or null for the middle of the county
export type LaidName = NameItem & {above: XY | null};
export type CountItem = Pick<NameItem, 'id' | 'spot' | 'friends' | 'faint'>;

export function whoHasBeen({visit, friends}: Pick<Place, 'visit' | 'friends'>): Who {
  const [first, second] = friends;
  return {you: !!visit, friends: second ? 'several' : (first?.color ?? '')};
}
const NOBODY: Who = {you: false, friends: ''};
const dotted = (p: Place, {map, includes}: Search) => map.dots && includes(p);
// how many friends have been, if it is more than one. Not beside stops, which have numbers too
const several = (p: Place, {map}: Search) =>
  p.friends.length > 1 && !map.stops.length ? String(p.friends.length) : '';

// the ones that fill their county, by that county
const byCounty = (places: readonly Place[]) =>
  new Map(places.flatMap(p => (isArea(p.list) ? [[p.in, p] as const] : [])));
export function countyItems(
  areas: readonly Area[],
  places: readonly Place[],
  search: Search,
): CountyItem[] {
  const at = byCounty(places);
  return areas.map(area => {
    const p = at.get(area.id);
    return {...area, who: p ? whoHasBeen(p) : NOBODY, faint: !!p && !search.includes(p)};
  });
}
export const placeItems = (
  places: readonly Place[],
  search: Search,
  toMap: Chart['toMap'],
): PlaceItem[] =>
  places.map(p => ({
    id: p.id,
    spot: toMap(...p.at),
    who: whoHasBeen(p),
    been: p.been,
    mark: shapeOf(p.list),
    faint: !search.includes(p),
    dotted: isArea(p.list) && dotted(p, search) && !several(p, search),
    number: search.number(p),
    next: p.id === search.map.next,
  }));
// u: pixels to a map unit. room: how wide each is on the screen. H: how tall the map is
export function spread<T extends {spot: XY}>(
  items: readonly T[],
  u: number,
  room: number,
  H: number,
): T[] {
  const spots = apart(
    items.map(p => p.spot),
    room / u,
    H,
  );
  return items.map((item, i) => ({...item, spot: spots[i]!}));
}
export function nameItems(
  areas: readonly Area[],
  places: readonly Place[],
  search: Search,
  toMap: Chart['toMap'],
): NameItem[] {
  const at = byCounty(places);
  // on a trip only its stops are drawn
  const marks = places.filter(
    p => !isArea(p.list) && (!search.map.stops.length || search.number(p)),
  );
  return areas.flatMap(({id, name, middle}) => {
    const p = at.get(id);
    if (!p && at.size) return [];
    const here = {
      dotted: !!p && dotted(p, search),
      number: !!p && !!search.number(p),
      friends: p ? several(p, search) : '',
    };
    // the number of friends is in place of the dot
    const own = p && (here.number || (here.dotted && !here.friends)) ? [p] : [];
    return {
      id,
      name,
      middle,
      spot: p ? toMap(...p.at) : middle,
      who: p ? whoHasBeen(p) : NOBODY,
      faint: !!p && !search.includes(p),
      ...here,
      stands: [...own, ...marks.filter(m => m.in === id)].map(x => x.id),
    };
  });
}
const countItems = (names: readonly NameItem[], u: number): CountItem[] =>
  names
    .filter(n => n.friends)
    .map(({id, middle, spot, dotted, friends, faint}) => ({
      id,
      friends,
      faint,
      spot: friendsSpot({middle, spot}, {dotted, named: namesFit(u)}, u),
    }));
// Each name goes above the highest thing in its county. With marks in it, only if one is in its
// way, because a mark can be at the edge, and then the name would be in the next county
export function laidNames(
  names: readonly NameItem[],
  places: readonly PlaceItem[],
  counts: readonly CountItem[],
  u: number,
): LaidName[] {
  const at = new Map(places.map(p => [p.id, p]));
  const count = new Map(counts.map(c => [c.id, c.spot]));
  return names.map(name => {
    const {middle, dotted, stands} = name;
    const here = stands.map(id => at.get(id)!);
    const spots = here.map(p => p.spot);
    const clear = ([x, y]: XY) =>
      Math.abs(x - middle[0]) > 48 / u || Math.abs(y - middle[1]) > 28 / u;
    if (here.some(p => p.mark) && spots.every(clear)) return {...name, above: null};
    const friends = count.get(name.id);
    // alone in the middle, the number of friends goes below the name
    if (friends && (dotted || spots.length)) spots.push(friends);
    const [above = null] = spots.sort((a, b) => a[1] - b[1]);
    return {...name, above};
  });
}
// What is drawn at a spot for this size of the map, moved apart so that nothing covers anything
// else, and the names above it. That is the stops of a trip, or else the marks, the dots and the
// numbers of friends. Dots and friends alone have room, because every county has a single
// courthouse
export function laidOut(
  places: readonly PlaceItem[],
  names: readonly NameItem[],
  u: number,
  room: number,
  H: number,
): {places: readonly PlaceItem[]; counts: readonly CountItem[]; names: readonly LaidName[]} {
  const counts = countItems(names, u);
  if (!places.some(p => p.mark || p.number))
    return {places, counts, names: laidNames(names, places, counts, u)};
  const drawn = places.filter(p => p.mark || p.dotted || p.number);
  const spots = apart(
    [...drawn, ...counts].map(p => p.spot),
    room / u,
    H,
  );
  const moved = <T extends {spot: XY}>(items: readonly T[], from: number) =>
    items.map((item, i) => ({...item, spot: spots[from + i]!}));
  const [there, friends] = [moved(drawn, 0), moved(counts, drawn.length)];
  return {places: there, counts: friends, names: laidNames(names, there, friends, u)};
}
