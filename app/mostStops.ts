// Which stops to make when there is only so much time: the most of them that fit, and of the ways
// through that many the quickest. From the first place to the last. Only numbers in here.
// Nobody can look at every way through 88 courthouses. So it starts once from each of them, adds
// stops for as long as they fit, and then takes parts out again to see if more fit in their place.
import {bestOrder, driveTime, shortened, type Times} from './bestOrder.ts';

const ROUNDS = 60; // how often a part is taken out. 3,000 times found nothing better
const LESS = 1e-6; // the smallest difference that counts

export function mostStops(times: Times, most: number): number[] {
  const end = times.length - 1;
  const t = (a: number, b: number) => times[a]![b]!;
  const drive = (order: readonly number[]) => driveTime(times, order);
  const fits = (time: number) => time <= most + LESS;
  const able = times.flatMap((_, i) => (i && i < end && fits(t(0, i) + t(i, end)) ? [i] : []));
  const better = (a: readonly number[], b: readonly number[]) =>
    a.length > b.length || (a.length === b.length && drive(a) < drive(b) - LESS);
  // where one more stop adds the least
  function spotFor(stop: number, order: readonly number[]) {
    let spot = {at: 1, adds: Infinity};
    for (let at = 1; at < order.length; at++) {
      const [a, b] = [order[at - 1]!, order[at]!];
      const adds = t(a, stop) + t(stop, b) - t(a, b);
      if (adds < spot.adds) spot = {at, adds};
    }
    return spot;
  }
  const withStop = (stop: number, at: number, order: readonly number[]) => [
    ...order.slice(0, at),
    stop,
    ...order.slice(at),
  ];
  // One more while there is time for it. If not, a shorter order or another stop may make some
  function filled(start: readonly number[], not: readonly number[] = []): number[] {
    let order = [...start];
    for (;;) {
      const time = drive(order);
      const left = able.filter(stop => !order.includes(stop) && !not.includes(stop));
      let next: number[] | null = null;
      let least = Infinity;
      for (const stop of left) {
        const {at, adds} = spotFor(stop, order);
        if (adds < least && fits(time + adds)) [least, next] = [adds, withStop(stop, at, order)];
      }
      if (!next) {
        const shorter = shortened(times, order);
        if (drive(shorter) < time - LESS) next = shorter;
      }
      if (!next) {
        let quickest = time - LESS;
        for (const out of order.slice(1, -1)) {
          const rest = order.filter(stop => stop !== out);
          const without = drive(rest);
          for (const stop of left) {
            const {at, adds} = spotFor(stop, rest);
            if (without + adds < quickest)
              [quickest, next] = [without + adds, withStop(stop, at, rest)];
          }
        }
      }
      if (!next) return order;
      order = next;
    }
  }
  let best = [0, end];
  for (const stop of able) {
    const order = filled([0, stop, end]);
    if (better(order, best)) best = order;
  }
  for (let i = 1; i <= ROUNDS && best.length > 3; i++) {
    // one to four of them, spread over the drive, and the same ones each time
    const n = best.length - 2;
    const size = 1 + Math.floor(((i * 0.618) % 1) * Math.min(n, 4));
    const from = 1 + Math.floor(((i * 0.755) % 1) * (n - size + 1));
    const out = best.slice(from, from + size);
    const rest = best.filter(stop => !out.includes(stop));
    const order = filled(filled(rest, out)); // others get the first chance
    if (better(order, best)) best = order;
  }
  const ordered = bestOrder(best.map(a => best.map(b => t(a, b)))).map(i => best[i]!);
  return drive(ordered) < drive(best) - LESS ? ordered : best;
}
