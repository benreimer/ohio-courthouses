// In place of the route service: a straight road through the places it is asked for, in their
// order, or how long the drive is between every two of them. It keeps what it was asked, and a
// test can make it fail or wait. roadGood: how many answers come before that
export const service = () => {
  self.asked = [];
  const real = self.fetch;
  self.fetch = async (url, o) => {
    if (!String(url).includes('project-osrm')) return real(url, o);
    self.asked.push(String(url));
    if (self.roadWaits) await new Promise(ok => (self.roadGo = ok));
    const fails = self.roadGood-- > 0 ? '' : self.roadFails;
    if (fails === 'offline') throw new TypeError('Load failed');
    if (fails) return new Response('no', {status: fails});
    const places = String(url)
      .match(/driving\/([^?]+)/)[1]
      .split(';')
      .map(p => p.split(',').map(Number));
    const meters = ([x1, y1], [x2, y2]) =>
      Math.hypot((x2 - x1) * 53, (y2 - y1) * 69) * 1.1 * 1609.344;
    if (String(url).includes('/table/v1/'))
      return Response.json({
        code: 'Ok',
        durations: places.map(a => places.map(b => meters(a, b) / 20)),
      });
    const legs = places.slice(1).map((p, i) => {
      const distance = meters(places[i], p);
      return {distance, duration: distance / 20};
    });
    const sum = what => legs.reduce((t, l) => t + l[what], 0);
    const coordinates = places.slice(1).flatMap((b, i) => {
      const a = places[i];
      return Array.from({length: 50}, (_, k) => [0, 1].map(j => a[j] + ((b[j] - a[j]) * k) / 50));
    });
    return Response.json({
      code: 'Ok',
      routes: [
        {
          legs,
          distance: sum('distance'),
          duration: sum('duration'),
          geometry: {type: 'LineString', coordinates: [...coordinates, places.at(-1)]},
        },
      ],
    });
  };
};
