// Dates and times: today's, how they are written for people, and
// whether one from a file makes sense.
const pad = (n: number) => String(n).padStart(2, '0');
export const today = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// fits in the name of a file, so two made on one day don't get the same one
export const dayAndTime = (d: Date) => `${today(d)}-${pad(d.getHours())}${pad(d.getMinutes())}`;
const parts = (s: string) => s.split('-').map(Number) as [number, number, number];
export const shortDate = (s: string) => {
  const [y, m, d] = parts(s);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};
export const monthOf = (d: Date) => d.toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
export function timeInWords(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (isNaN(+d)) return '';
  const t = d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
  return (
    (d.toDateString() === now.toDateString()
      ? 'today'
      : d.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})) +
    ' at ' +
    t
  );
}
// how long something takes
export function inHours(minutes: number): string {
  const [h, min] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  return [h && `${h} h`, (min || !h) && `${min} min`].filter(Boolean).join(' ');
}
export const isStamp = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d\d-\d\dT/.test(s) && !isNaN(Date.parse(s));
export const isDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
// no month 13 or 30 February
const isRealDay = (s: string) => {
  const [y, m, d] = parts(s);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
export const okDate = (d: unknown): d is string =>
  isDate(d) && isRealDay(d) && d >= '1900-01-01' && d <= today();
