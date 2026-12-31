// The names people give to friends and to saved trips.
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
