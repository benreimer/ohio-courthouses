// Asks the phone where it is. When that doesn't work it answers with the reason, and
// locationView.ts has the words for it.
import {isNearOhio} from '../places/distance.ts';
import type {Spotted} from '../shared/types.ts';
export type Spot = Pick<Spotted, 'lat' | 'lng'>;
const METERS = 1609.344; // in a mile
const DAY = 24 * 3600_000;
// no answer, the browser can't, not near Ohio, not allowed, not found
export type NoSpot = 'slow' | 'none' | 'far' | 'refused' | 'lost';
export const findMe = (phone: Geolocation | undefined = navigator.geolocation, patience = 45000) =>
  new Promise<Spotted | NoSpot>(answer => {
    // long, because the permission question may be on screen
    const timer = setTimeout(() => answer('slow'), patience);
    const say = (x: Spotted | NoSpot) => {
      clearTimeout(timer);
      answer(x);
    };
    if (!phone) return say('none');
    phone.getCurrentPosition(
      ({coords}) => {
        const spot = {lat: +coords.latitude.toFixed(5), lng: +coords.longitude.toFixed(5)};
        say(isNearOhio(spot) ? {...spot, within: coords.accuracy / METERS} : 'far');
      },
      e => say(e.code === 1 ? 'refused' : 'lost'),
      {enableHighAccuracy: true, timeout: 12000, maximumAge: 0},
    );
  });
// One question at a time, so nobody is asked twice at once. Whoever wants to know while it is
// looking gets the same answer
let looking: ReturnType<typeof findMe> | null = null;
export const whereAmI = () =>
  (looking ??= findMe().finally(() => {
    looking = null;
  }));

/* ---------- whether it would have to ask first ---------- */
export async function permission(): Promise<PermissionState | null> {
  // null: it can't say
  try {
    return (await navigator.permissions.query({name: 'geolocation'})).state;
  } catch {
    return null;
  }
}
// An iPhone says 'prompt' each time the app is opened, also when it was allowed before. One that
// was tried on December 31, 2026 then didn't ask again. By WebKit's own code, two times Allow are
// good for a day (WKWebGeolocationPolicyDeciderIOS.mm). Chrome on a Mac can be trusted
const forgets = () =>
  /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);
// foundAt: when it last said where it is
export async function willNotAsk(foundAt: number) {
  const says = await permission();
  return says === 'granted' || (says === 'prompt' && forgets() && Date.now() - foundAt < DAY);
}
