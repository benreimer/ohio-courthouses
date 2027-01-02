// The lists of places to choose from. One is open at a time, and the map, the list, the count, near
// me and the trips follow it. Visits, friends and backups are about all of them.
import type {Kind, Site} from '../shared/types.ts';

// in the order they are offered
export const LISTS: readonly Kind[] = ['courthouse', 'presidential'];
export const isList = (x: unknown): x is Kind => LISTS.some(kind => kind === x);
export const listed = (sites: readonly Site[], list: Kind) => sites.filter(s => s.kind === list);
// What people call a place: in a list, and in a sentence. A courthouse goes by its county
export const nameOf = ({kind, county, main}: Pick<Site, 'kind' | 'county' | 'main'>) =>
  kind === 'courthouse' ? county : main.name;
export const calledOf = ({kind, county, main}: Pick<Site, 'kind' | 'county' | 'main'>) =>
  kind === 'courthouse' ? `${county} County` : main.name;
