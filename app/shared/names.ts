// Names: the ones people give to friends and to saved trips, and several in a sentence.
export const NAME_LENGTH = 40;
export const tidyName = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, NAME_LENGTH);
// for where there is little room. most: how many letters fit
export const shortName = (s: string, most: number) => {
  const letters = [...s];
  return letters.length > most
    ? letters
        .slice(0, most - 1)
        .join('')
        .trimEnd() + '…'
    : s;
};
export const named = <T extends {name: string}>(all: readonly T[], name: string): T | undefined =>
  all.find(x => x.name.toLowerCase() === name.toLowerCase());
// the same name with a number, if it is taken
export function freeName(name: string, taken: readonly {name: string}[]): string {
  let n = 1;
  const next = () => {
    const end = n === 1 ? '' : ` (${n})`;
    return shortName(name, NAME_LENGTH - end.length) + end;
  };
  while (named(taken, next())) n++;
  return next();
}
// several in a sentence
export const joinNames = (a: readonly string[]) =>
  a.length < 2
    ? a.join('')
    : a.length === 2
      ? a.join(' and ')
      : `${a[0]} and ${a.length - 1} others`;
