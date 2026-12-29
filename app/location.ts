// Asks the phone where it is. When that doesn't work, the error's message is what to tell the person.
import {num} from './logic.js';
export type Spot = {lat: number; lng: number};
export const findMe = (phone: Geolocation | undefined = navigator.geolocation, patience = 45000) => new Promise<Spot>((ok, no) => {   // long, because the permission question may be on screen
  const fail = (why: string) => { clearTimeout(timer); no(new Error(why)); };
  const timer = setTimeout(() => fail("The phone didn't answer. Try again, or type a town."), patience);
  if (!phone) return fail("This browser can't read your location. Type a town or tap the map.");
  phone.getCurrentPosition(({coords}) => {
    const lat = +coords.latitude.toFixed(5), lng = +coords.longitude.toFixed(5);
    if (!num(lat, 36, 45) || !num(lng, -90, -75)) return fail("You're a long way from Ohio. Type a town to start from instead.");
    clearTimeout(timer); ok({lat, lng});
  }, e => fail(e.code === 1 ? "The phone didn't allow it. Check Location Services in the phone's settings, or type a town." : "The phone couldn't find where you are. Try again outside, or type a town."),
  {enableHighAccuracy: true, timeout: 12000, maximumAge: 0});
});
export const willNotAsk = async () => { try { return (await navigator.permissions.query({name: 'geolocation'})).state === 'granted'; } catch { return false; } };
