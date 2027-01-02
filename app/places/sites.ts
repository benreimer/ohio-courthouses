// The places to visit, put together from the files that come with the app. Each has an ID of its
// own. A courthouse goes by the code of its county, and nothing else about a place is read from
// its ID.
import {courthouse, type PlaceId} from '../shared/ids.ts';
import type {About, Building, County, ListId, MainBuilding, Site} from '../shared/types.ts';

// As the files have them. The building of a county only says which county, and the order is that of
// the counties. A place that is on an earlier list too only says its ID
type CountyRow = Pick<County, 'fips' | 'county'> & {seat: string};
type BuildingRow = Pick<County, 'fips'> & {main: MainBuilding; also?: Building[]};
type SiteRow = Pick<Site, 'in' | 'town' | 'main'> & {id: PlaceId; about: About};
type Row = BuildingRow | SiteRow | Pick<SiteRow, 'id'>;
export type ListRows = {id: ListId; rows: readonly Row[]};

export function sitesOf(counties: readonly CountyRow[], lists: readonly ListRows[]): Site[] {
  const names = new Map(counties.map(c => [c.fips, c.county]));
  const sites = new Map<PlaceId, Site>();
  for (const {id: list, rows} of lists) {
    const buildings = new Map(rows.flatMap(r => ('fips' in r ? [[r.fips, r] as const] : [])));
    for (const {fips, county, seat} of counties) {
      const building = buildings.get(fips);
      if (!building) continue;
      const {main, also} = building;
      const site: Site = {id: courthouse(fips), on: [list], in: fips, county, town: seat, main};
      sites.set(site.id, also ? {...site, also} : site);
    }
    for (const row of rows) {
      if ('fips' in row) continue;
      const before = sites.get(row.id);
      if (before) sites.set(row.id, {...before, on: [...before.on, list]});
      else if ('main' in row)
        sites.set(row.id, {...row, on: [list], county: (row.in && names.get(row.in)) ?? ''});
    }
  }
  return [...sites.values()];
}
