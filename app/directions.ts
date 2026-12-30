// Where a courthouse is, in words, and the link that opens it in a maps app.
import type {Building, MapsApp} from './types.ts';

export const fullAddress = (b: Building) => `${b.street}, ${b.city}, OH ${b.zip}`;
export const buildingFacts = (b: Building) =>
  [b.built && 'Built ' + b.built, b.use].filter(Boolean).join('. ') + '.';
// The maps apps to choose from. The address goes at the end of the link.
const APPS: Record<MapsApp, {name: string; link: string}> = {
  apple: {name: 'Apple Maps', link: 'https://maps.apple.com/?daddr='},
  google: {name: 'Google Maps', link: 'https://www.google.com/maps/dir/?api=1&destination='},
  waze: {name: 'Waze', link: 'https://waze.com/ul?navigate=yes&q='},
};
export const isMapsApp = (x: unknown): x is MapsApp =>
  typeof x === 'string' && Object.hasOwn(APPS, x);
export const MAPS_APPS = Object.keys(APPS)
  .filter(isMapsApp)
  .map(id => ({id, name: APPS[id].name}));
export const directionsLink = (app: MapsApp, b: Building) =>
  APPS[app].link + encodeURIComponent(fullAddress(b));
