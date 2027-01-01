// Where a courthouse is, in words, and the links that open one in a maps app, or several in a row.
import type {Building, End, MapsApp} from './types.ts';

export const fullAddress = (b: Building) => `${b.street}, ${b.city}, OH ${b.zip}`;
export const buildingFacts = (b: Building) =>
  [b.built && 'Built ' + b.built, b.use].filter(Boolean).join('. ') + '.';
// The maps apps to choose from. link: the address goes at its end. several: the same for the places
// to go through, already encoded, and the last one. An app without it takes one place at a time.
// asks: what to send for a building, if the address won't do. Google gets the name as well where it
// takes the address for another place, and only there: in other towns a name leads to a list of
// courts, or to the new courthouse in place of the old one
// Apple's is a newer kind of link, for iOS 18.4 and later, so one place keeps the older kind
type App = {
  name: string;
  link: string;
  asks?: (b: Building) => string;
  several?: (through: string[], last: string) => string;
};
const APPS: Record<MapsApp, App> = {
  apple: {
    name: 'Apple Maps',
    link: 'https://maps.apple.com/?daddr=',
    several: (through, last) =>
      `https://maps.apple.com/directions?mode=driving&destination=${last}${through.map(p => `&waypoint=${p}`).join('')}`,
  },
  google: {
    name: 'Google Maps',
    link: 'https://www.google.com/maps/dir/?api=1&destination=',
    asks: b => (b.byName ? `${b.name}, ` : '') + fullAddress(b),
    several: (through, last) =>
      `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${last}&waypoints=${through.join('%7C')}`,
  },
  waze: {name: 'Waze', link: 'https://waze.com/ul?navigate=yes&q='},
};
// Google takes nine on the way and the last one. Apple doesn't say, and ten works
const MOST = 10;
export const isMapsApp = (x: unknown): x is MapsApp =>
  typeof x === 'string' && Object.hasOwn(APPS, x);
export const MAPS_APPS = Object.keys(APPS)
  .filter(isMapsApp)
  .map(id => ({id, name: APPS[id].name}));
export const directionsLink = (app: MapsApp, b: Building) =>
  APPS[app].link + encodeURIComponent((APPS[app].asks ?? fullAddress)(b));

// A town goes by its name, because its middle can be a place nobody can drive to. The ones around
// Ohio have their state in it. Two towns share a name, and those go by position, as a spot does
const endPlace = ({lat, lng, town, spot}: End) =>
  spot || !town || town.includes('(')
    ? [lat, lng].map(n => +n.toFixed(5)).join()
    : town.includes(',')
      ? town
      : `${town}, OH`;
export type Several = {href: string; stops: number; end: boolean; name: string};
// The next stops, and where the trip ends if that is somewhere else, as far as they fit. It starts
// where the phone is. null if Directions does the same, or if the app can't
export function severalLink(
  app: MapsApp,
  left: readonly Building[], // in driving order
  end: End | null,
): Several | null {
  const {name, several, asks = fullAddress} = APPS[app];
  const all = left.length + (end ? 1 : 0) <= MOST;
  // the end is never left over on its own, because once the last stop is visited this link is gone
  const stops = all ? left.length : left.length === MOST && end ? MOST - 1 : MOST;
  const places = left.slice(0, stops).map(asks);
  if (all && end) places.push(endPlace(end));
  if (!several || places.length < 2) return null;
  const [last, ...through] = places.map(encodeURIComponent).reverse();
  return {href: several(through.reverse(), last!), stops, end: all && !!end, name};
}
