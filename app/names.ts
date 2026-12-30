// The names people give to friends and to saved trips.
export const tidyName = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, 40);
export const named = <T extends {name: string}>(all: readonly T[], name: string): T | undefined =>
  all.find(x => x.name.toLowerCase() === name.toLowerCase());
