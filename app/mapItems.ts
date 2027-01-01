// What each layer of the map draws. A county is an area and a place is a spot. Both have a name,
// who has been there, and whether they are faint, and only places have visits. A county looks like
// its courthouse, so the two can never disagree.
// No screen in here, so tests/unit can check it directly.
import {courthouse, type PlaceId} from './ids.ts';
import type {Who} from './mapLook.ts';
import type {Area, Chart, XY} from './mapView.ts';
import type {Place} from './places.ts';
import type {Search} from './search.ts';

type Item = {who: Who; faint: boolean};
export type CountyItem = Area & Item;
// number: of a stop, in place of a dot. next: the stop that stands out
export type PlaceItem = {
  id: PlaceId;
  spot: XY;
  who: Who;
  been: boolean; // counts toward the goal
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
    dotted: dotted(p, search) && !several(p, search),
    number: search.number(p),
    next: p.id === search.map.next,
  }));
export function nameItems(
  areas: readonly Area[],
  places: readonly Place[],
  search: Search,
  toMap: Chart['toMap'],
): NameItem[] {
  const at = byId(places);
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
