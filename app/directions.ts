// Where a courthouse is, in words, and the link that opens it in a maps app.
import type {Building, MapsApp} from './types.ts';

export const fullAddress = (b: Building) => `${b.street}, ${b.city}, OH ${b.zip}`;
export const buildingFacts = (b: Building) => [b.built && 'Built ' + b.built, b.use].filter(Boolean).join('. ') + '.';
// Which maps app Directions opens.
export const APPS: Record<MapsApp, string> = {apple: 'https://maps.apple.com/?daddr=', google: 'https://www.google.com/maps/dir/?api=1&destination=', waze: 'https://waze.com/ul?navigate=yes&q='};
export const isMapsApp = (x: unknown): x is MapsApp => typeof x === 'string' && Object.hasOwn(APPS, x);
export const directionsLink = (app: MapsApp, b: Building) => APPS[app] + encodeURIComponent(fullAddress(b));
