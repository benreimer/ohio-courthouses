// Asks the phone where it is. When that doesn't work it answers with the reason, and
// locationView.ts has the words for it.
import {isNearOhio} from './distance.ts';
export type Spot = {lat: number; lng: number};
// no answer, the browser can't, not near Ohio, not allowed, not found
export type NoSpot = 'slow' | 'none' | 'far' | 'refused' | 'lost';
export const findMe = (phone: Geolocation | undefined = navigator.geolocation, patience = 45000) =>
  new Promise<Spot | NoSpot>(answer => {
    // long, because the permission question may be on screen
    const timer = setTimeout(() => answer('slow'), patience);
    const say = (x: Spot | NoSpot) => {
      clearTimeout(timer);
      answer(x);
    };
    if (!phone) return say('none');
    phone.getCurrentPosition(
      ({coords}) => {
        const spot = {lat: +coords.latitude.toFixed(5), lng: +coords.longitude.toFixed(5)};
        say(isNearOhio(spot) ? spot : 'far');
      },
      e => say(e.code === 1 ? 'refused' : 'lost'),
      {enableHighAccuracy: true, timeout: 12000, maximumAge: 0},
    );
  });
export const willNotAsk = async () => {
  try {
    return (await navigator.permissions.query({name: 'geolocation'})).state === 'granted';
  } catch {
    return false;
  }
};
