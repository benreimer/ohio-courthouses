// Which of the ends, roads and drives that the phone kept, or that came with a backup, still make
// sense. Each answers null for one that doesn't.
import {isNearOhio} from '../places/distance.ts';
import type {Leg} from './route.ts';
import type {End, Point, Road, Unchecked, Way} from '../shared/types.ts';

export const amount = (n: unknown): n is number => Number.isFinite(n) && (n as number) >= 0;
export function cleanEnd(saved: unknown): End | null {
  const {lat, lng, town, spot} = (saved ?? {}) as Unchecked<End>;
  const at = {lat, lng};
  return isNearOhio(at)
    ? {lat: at.lat, lng: at.lng, town: typeof town === 'string' ? town : '', spot: spot === true}
    : null;
}
// anywhere, because a road between two places near Ohio can swing far from it
const isPoint = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isLine = (line: unknown): line is Point[] =>
  Array.isArray(line) && line.length > 1 && line.every(isPoint);
export function cleanRoad(saved: unknown): Road | null {
  const {line, miles, minutes} = (saved ?? {}) as Unchecked<Road>;
  return isLine(line) && amount(miles) && amount(minutes) ? {line, miles, minutes} : null;
}
export const isLeg = (x: unknown): x is Leg =>
  Array.isArray(x) && x.length === 2 && x.every(amount);
export function cleanWay(saved: unknown): Way | null {
  const {from, to, first, line} = (saved ?? {}) as Unchecked<Way>;
  const ends = {from: cleanEnd(from), to: cleanEnd(to)};
  return ends.from && ends.to && isLine(line) && isLeg(first)
    ? {from: ends.from, to: ends.to, first, line}
    : null;
}
