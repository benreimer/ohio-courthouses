// What each layer of the map draws. A county is an area and a place is a spot. Both have a name,
// who has been there, and whether they are faint, and only places have visits. A county looks like
// its courthouse, so the two can never disagree.
// No screen in here, so tests/unit can check it directly.
import {courthouse, type PlaceId} from '../shared/ids.ts';
import type {Who} from './mapLook.ts';
import {apart, type Area, type Chart, type XY} from './mapView.ts';
import type {Place} from '../places/places.ts';
import type {Search} from '../places/search.ts';

type Item = {who: Who; faint: boolean};
export type CountyItem = Area & Item;
// marked: it has a mark of its own, whatever the search draws. A courthouse has its county for
// that. number: of a stop, in place of a dot. next: the stop that stands out
export type PlaceItem = {
  id: PlaceId;
  spot: XY;
  who: Who;
  been: boolean; // counts toward the goal
  marked: boolean;
  faint: boolean;
  dotted: boolean;
  number: string;
  next: boolean;
};
// A county's name, with what it has to make way for: a dot or a number at its courthouse, and the
// number of friends, if several have been
export type NameItem = Pick<Area, 'id' | 'name' | 'middle'> &
  Item & {spot: XY; dotted: boolean; number: boolean; friends: string};

export function whoHasBeen({visit, friends}: Pick<Place, 'visit' | 'friends'>): Who {
  const [first, second] = friends;
  return {you: !!visit, friends: second ? 'several' : (first?.color ?? '')};
}
const NOBODY: Who = {you: false, friends: ''};
const dotted = (p: Place, {map, includes}: Search) => map.dots && includes(p);
// how many friends have been, if it is more than one. Not beside stops, which have numbers too
const several = (p: Place, {map}: Search) =>
  p.friends.length > 1 && !map.stops.length ? String(p.friends.length) : '';

// A courthouse shows as its county, and any other place as a mark
const isArea = (p: Place) => p.id === courthouse(p.in);
const byId = (places: readonly Place[]): ReadonlyMap<PlaceId, Place> =>
  new Map(places.map(p => [p.id, p]));
export function countyItems(
  areas: readonly Area[],
  places: readonly Place[],
  search: Search,
): CountyItem[] {
  const at = byId(places);
  return areas.map(area => {
    const p = at.get(courthouse(area.id));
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
    marked: !isArea(p),
    faint: !search.includes(p),
    dotted: isArea(p) && dotted(p, search) && !several(p, search),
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
  const at = byId(places);
  // with marks on the map, a name makes way for the top one in its county
  if (places.some(p => !isArea(p)))
    return areas.map(({id, name, middle}) => {
      const tops = places.filter(p => p.in === id).map(p => toMap(...p.at));
      const [top] = tops.sort((a, b) => a[1] - b[1]);
      const mark = {spot: top ?? middle, dotted: !!top, number: !!top, friends: ''};
      return {id, name, middle, who: NOBODY, faint: false, ...mark};
    });
  return areas.flatMap(({id, name, middle}) => {
    const p = at.get(courthouse(id));
    return p
      ? {
          id,
          name,
          middle,
          spot: toMap(...p.at),
          who: whoHasBeen(p),
          faint: !search.includes(p),
          dotted: dotted(p, search),
          number: !!search.number(p),
          friends: several(p, search),
        }
      : [];
  });
}
