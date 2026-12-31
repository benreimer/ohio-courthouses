// What of a saved trip goes in a backup. The file can go to friends, so it never says where someone
// started or ended, only which town that is closest to. The trip on the phone stays as it is.
import {closestTown} from './distance.ts';
import {withCities} from './ohio.ts';
import {roadFrom} from './roadLine.ts';
import type {TripEntry} from './backupKinds.ts';
import type {Leg} from './route.ts';
import type {End, OneWay, Point, SavedTrip, State} from './types.ts';

type Places = Pick<State, 'towns' | 'byCode'>;
export function tripForBackup(trip: SavedTrip, places: Places): TripEntry {
  // each by name, so something new on a trip is only in a backup once a format has it
  const {id, name, savedAt, from, already, stops} = trip;
  const said = {id, name, savedAt, from, already};
  if (trip.way) return {...said, ...withoutSpots({stops, way: trip.way}, places)};
  return {...said, stops, hours: trip.hours, ...(trip.days ? {days: trip.days} : {})};
}

// Several trips from the same home, each with the exact miles to a courthouse, would still give it
// away. To the nearest five they say no more than the town does
const five = (n: number) => Math.max(5, Math.round(n / 5) * 5);
const rounded = ([miles, minutes]: Leg): Leg => [five(miles), five(minutes)];
type Drive = Pick<OneWay, 'stops' | 'way'>;
function withoutSpots({stops, way}: Drive, {towns, byCode}: Places): Drive {
  const all = withCities(towns);
  const inTown = (end: End): End => {
    const {town} = closestTown(all, end.lat, end.lng)!;
    return {...end, lat: town[1], lng: town[2]};
  };
  const cut = (line: readonly Point[], stop: OneWay['stops'][number], {lat, lng}: End) => [
    [lat, lng] as const,
    ...roadFrom(line, byCode.get(stop[0])!.main.at),
  ];
  let {from, to, first, line} = way;
  let last = stops.at(-1)!;
  if (from.spot) {
    from = inTown(from);
    line = cut(line, stops[0]!, from);
    first = rounded(first);
  }
  if (to.spot) {
    to = inTown(to);
    line = cut(line.toReversed(), last, to).reverse();
    last = [last[0], ...rounded([last[1], last[2]])];
  }
  return {stops: [...stops.slice(0, -1), last], way: {from, to, first, line}};
}
