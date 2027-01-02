// The places to visit, put together from the files that come with the app. Each has an ID of its
// own. A courthouse goes by the code of its county, and nothing else about a place is read from
// its ID.
import {courthouse, type PlaceId} from '../shared/ids.ts';
import type {About, Building, County, MainBuilding, Site} from '../shared/types.ts';

// as the files have them
type CountyRow = County & {seat: string};
type BuildingRow = Pick<County, 'fips'> & {main: MainBuilding; also?: Building[]};
type SiteRow = Pick<Site, 'in' | 'town' | 'main'> & {id: PlaceId; about: About};
// in the order of the counties. One without a building is left out
export function courthousesOf(
  counties: readonly CountyRow[],
  buildings: readonly BuildingRow[],
): Site[] {
  const at = new Map(buildings.map(({fips, ...rest}) => [fips, rest]));
  return counties.flatMap(({fips, county, seat}) => {
    const building = at.get(fips);
    return building
      ? {id: courthouse(fips), kind: 'courthouse', in: fips, county, town: seat, ...building}
      : [];
  });
}
// in the order they came, which is that of the presidents
export function presidentialOf(
  counties: readonly Pick<County, 'fips' | 'county'>[],
  rows: readonly SiteRow[],
): Site[] {
  const names = new Map(counties.map(c => [c.fips, c.county]));
  return rows.flatMap(row => {
    const county = names.get(row.in);
    return county ? {...row, kind: 'presidential', county} : [];
  });
}
