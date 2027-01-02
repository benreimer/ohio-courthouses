// Where a place is, in words, and the links that open one in a maps app, or several in a row.
import type {Building, End, MapsApp} from '../shared/types.ts';

export const fullAddress = (b: Building) => `${b.street}, ${b.city}, OH ${b.zip}`;
export const buildingFacts = (b: Building) =>
  [b.built && 'Built ' + b.built, b.use].filter(Boolean).join('. ') + '.';
// A place to send to a maps app: in words, where it is, and the ID that Google Maps has for it. The
// words are read anew each time, and now and then as another place. The ID is that one building
type Place = {words: string; at?: readonly [number, number]; google?: string; apple?: string};
const place = ({at, google, ...b}: Building & Pick<Place, 'at'>): Place => ({
  words: fullAddress(b),
  at,
  google,
  // without a house number, Apple Maps only reads the ZIP code
  apple: at && !/^\d/.test(b.street) ? at.join() : undefined,
});
// A town at the end goes by its name, because its middle can be a place nobody can drive to. The
// ones around Ohio have their state in it. Two towns share a name, and those go by position, as a
// spot does
function endPlace({lat, lng, town, spot}: End): Place {
  const at = [+lat.toFixed(5), +lng.toFixed(5)] as const;
  if (spot || !town || town.includes('(')) return {words: at.join(), at};
  return {words: town.includes(',') ? town : `${town}, OH`, at};
}
const param = (name: string, value: string | undefined) =>
  value ? `&${name}=${encodeURIComponent(value)}` : '';

// The maps apps to choose from: the link to one place, and the one that goes through others first.
// An app without the second takes one place at a time
type App = {
  name: string;
  one: (to: Place) => string;
  several?: (through: Place[], last: Place) => string;
};
const googleEnd = (to: Place) =>
  param('destination', to.words) + param('destination_place_id', to.google);
// its IDs go by their order, so they are left out if one is missing
function googleThrough(places: Place[]) {
  const ids = places.flatMap(p => p.google ?? []);
  return (
    param('waypoints', places.map(p => p.words).join('|')) +
    param('waypoint_place_ids', ids.length === places.length ? ids.join('|') : '')
  );
}
const forApple = ({apple, words}: Place) => apple ?? words;
const GOOGLE = 'https://www.google.com/maps/dir/?api=1';
const APPS: Record<MapsApp, App> = {
  // several stops need a newer kind of link, for iOS 18.4 and later. One place keeps the older
  // kind. It has IDs too, but often of an office in the building, and an office can move
  apple: {
    name: 'Apple Maps',
    one: to => 'https://maps.apple.com/?daddr=' + encodeURIComponent(forApple(to)),
    several: (through, last) =>
      'https://maps.apple.com/directions?mode=driving' +
      param('destination', forApple(last)) +
      through.map(p => param('waypoint', forApple(p))).join(''),
  },
  google: {
    name: 'Google Maps',
    one: to => GOOGLE + googleEnd(to),
    several: (through, last) =>
      GOOGLE + '&travelmode=driving' + googleEnd(last) + googleThrough(through),
  },
  // it has no IDs, and a position can't be read wrong
  waze: {
    name: 'Waze',
    one: ({at, words}) =>
      `https://waze.com/ul?${at ? 'll=' + at.join('%2C') : 'q=' + encodeURIComponent(words)}&navigate=yes`,
  },
};
// Google takes nine on the way and the last one. Apple doesn't say, and ten works
const MOST = 10;
export const isMapsApp = (x: unknown): x is MapsApp =>
  typeof x === 'string' && Object.hasOwn(APPS, x);
export const MAPS_APPS = Object.keys(APPS)
  .filter(isMapsApp)
  .map(id => ({id, name: APPS[id].name}));
export const directionsLink = (app: MapsApp, b: Building) => APPS[app].one(place(b));

export type Several = {href: string; stops: number; end: boolean; name: string};
// The next stops, and where the trip ends if that is somewhere else, as far as they fit. It starts
// where the phone is. null if Directions does the same, or if the app can't
export function severalLink(
  app: MapsApp,
  left: readonly Building[], // in driving order
  end: End | null,
): Several | null {
  const {name, several} = APPS[app];
  const all = left.length + (end ? 1 : 0) <= MOST;
  // the end is never left over on its own, because once the last stop is visited this link is gone
  const stops = all ? left.length : left.length === MOST && end ? MOST - 1 : MOST;
  const places = left.slice(0, stops).map(place);
  if (all && end) places.push(endPlace(end));
  const last = places.pop();
  if (!several || !last || !places.length) return null;
  return {href: several(places, last), stops, end: all && !!end, name};
}
