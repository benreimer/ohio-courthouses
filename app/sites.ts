// The places to visit, put together from the files that come with the app. Each has an ID of its
// own. A courthouse goes by the code of its county, and nothing else about a place is read from
// its ID.
import {courthouse} from './ids.ts';
import type {Building, County, MainBuilding, Site} from './types.ts';

// as the files have them
type CountyRow = County & {seat: string};
type BuildingRow = Pick<County, 'fips'> & {main: MainBuilding; also?: Building[]};
// in the order of the counties. One without a building is left out
export function courthousesOf(
  counties: readonly CountyRow[],
  buildings: readonly BuildingRow[],
): Site[] {
  const at = new Map(buildings.map(({fips, ...rest}) => [fips, rest]));
  return counties.flatMap(({fips, county, seat}) => {
    const building = at.get(fips);
    return building ? {id: courthouse(fips), in: fips, county, town: seat, ...building} : [];
  });
}
