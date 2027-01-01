// The order of some places that takes the least time, from the first of them to the last. It is
// never longer than the order they come in. Only numbers in here. times: how long the drive is from
// each place to each other one, which can differ from the way back.
// OSRM can do this too, but from ten places on it only comes close. One trip through eight
// courthouses came back 1 h 49 min longer than it had to be.
export type Times = readonly (readonly number[])[];
export const driveTime = (times: Times, order: readonly number[]) =>
  order.reduce((sum, to, i) => (i ? sum + times[order[i - 1]!]![to]! : 0), 0);

// the most stops between the first and the last with every order looked at. One more takes twice
// as long, and a phone does this many in a moment
export const EVERY_ORDER = 12;

export function bestOrder(times: Times, every = EVERY_ORDER): number[] {
  const places = times.map((_, i) => i);
  return places.length - 2 <= every ? exact(times, places) : close(times, places);
}

// The best order of these places, with the first and the last where they are. For each group of
// stops, and each one of them that could be the last so far, it keeps the quickest way there.
function exact(times: Times, places: readonly number[]): number[] {
  const n = places.length - 2;
  if (n < 2) return [...places];
  const [start, end] = [places[0]!, places[n + 1]!];
  const between = (i: number, j: number) => times[places[i + 1]!]![places[j + 1]!]!;
  const groups = 1 << n; // a group is a number with a bit for each stop
  const least = new Float64Array(groups * n).fill(Infinity);
  const before = new Int8Array(groups * n).fill(-1);
  for (let i = 0; i < n; i++) least[(1 << i) * n + i] = times[start]![places[i + 1]!]!;
  for (let group = 1; group < groups; group++)
    for (let last = 0; last < n; last++) {
      const sofar = least[group * n + last]!;
      if (sofar === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if (group & (1 << next)) continue;
        const at = (group | (1 << next)) * n + next;
        const sum = sofar + between(last, next);
        if (sum < least[at]!) [least[at], before[at]] = [sum, last];
      }
    }
  const all = groups - 1;
  let last = 0;
  const home = (i: number) => least[all * n + i]! + times[places[i + 1]!]![end]!;
  for (let i = 1; i < n; i++) if (home(i) < home(last)) last = i;
  const order: number[] = [];
  for (let group = all; last >= 0;) {
    order.unshift(places[last + 1]!);
    const earlier = before[group * n + last]!;
    group ^= 1 << last;
    last = earlier;
  }
  return [start, ...order, end];
}

// Close to the best, for more stops than that. Each one goes where it adds the least, and then
// parts of the drive are moved and turned around for as long as that helps. That can end in an
// order where no single move helps and another one is still shorter. So it is cut in five a few
// times, with the three in the middle the other way around, to see if something better comes out.
function close(times: Times, places: readonly number[]): number[] {
  const drive = (order: readonly number[]) => driveTime(times, order);
  const n = places.length;
  const again = Math.min(100, Math.ceil(5e6 / n ** 3)); // more places take a lot longer each time
  // also from the order they came in, so it never gets longer
  let best = shortened(times, places);
  const other = shortened(times, inserted(times, places));
  if (drive(other) < drive(best)) best = other;
  for (let i = 1; i <= again; i++) {
    // spread over the drive, and the same ones each time
    const [a, b, c, d] = [0.618, 0.755, 0.57, 0.81]
      .map(step => 1 + Math.floor(((i * step) % 1) * (n - 1)))
      .sort((x, y) => x - y) as [number, number, number, number];
    const parts = [best.slice(0, a), best.slice(c, d), best.slice(b, c), best.slice(a, b)];
    const order = shortened(times, [...parts.flat(), ...best.slice(d)]);
    if (drive(order) < drive(best) - 1e-6) best = order;
  }
  return best;
}
function inserted(times: Times, places: readonly number[]): number[] {
  const order = [places[0]!, places.at(-1)!];
  const adds = (place: number, at: number) => {
    const [a, b] = [order[at - 1]!, order[at]!];
    return times[a]![place]! + times[place]![b]! - times[a]![b]!;
  };
  for (const place of places.slice(1, -1)) {
    let at = 1;
    for (let i = 2; i < order.length; i++) if (adds(place, i) < adds(place, at)) at = i;
    order.splice(at, 0, place);
  }
  return order;
}
// Takes the part that saves the most somewhere else, turned around or not, until none does
export function shortened(times: Times, start: readonly number[]): number[] {
  let order = [...start];
  const end = order.length - 1;
  const t = (i: number, j: number) => times[order[i]!]![order[j]!]!;
  for (;;) {
    // how much longer the drive so far takes the other way around
    const turning = [0];
    for (let i = 1; i <= end; i++) turning.push(turning[i - 1]! + t(i, i - 1) - t(i - 1, i));
    let saves = 1e-6;
    let move: {from: number; to: number; at: number; turned: boolean} | null = null;
    for (let from = 1; from < end; from++)
      for (let to = from; to < end; to++) {
        const without = t(from - 1, from) + t(to, to + 1) - t(from - 1, to + 1);
        const turn = turning[to]! - turning[from]!;
        for (let at = 0; at < end; at++) {
          if (at >= from && at <= to) continue;
          // in the gap after at, or back in its own
          const next = at === from - 1 ? to + 1 : at + 1;
          const gap = t(at, next);
          const straight = without - t(at, from) - t(to, next) + gap;
          const turned = without - t(at, to) - t(from, next) + gap - turn;
          const most = Math.max(straight, turned);
          if (most > saves) [saves, move] = [most, {from, to, at, turned: turned > straight}];
        }
      }
    if (!move) return order;
    const {from, to, at, turned} = move;
    const part = order.slice(from, to + 1);
    if (turned) part.reverse();
    const rest = [...order.slice(0, from), ...order.slice(to + 1)];
    const into = at < from ? at + 1 : at - part.length + 1;
    order = [...rest.slice(0, into), ...part, ...rest.slice(into)];
  }
}
