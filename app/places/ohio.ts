// What is only true of Ohio, and was written down in more than one place. A second state
// would get a file like this one.
import type {Town} from '../shared/types.ts';
type Range = readonly [least: number, most: number];
// lat and lng: close enough to start from, which is Ohio and a good way around it
export const OHIO: {counties: number; lat: Range; lng: Range} = {
  counties: 88,
  lat: [36, 45],
  lng: [-90, -75],
};
// The bigger cities around it, where a drive through Ohio may start or end
export const withCities = (towns: readonly Town[]): Town[] => [...towns, ...AROUND];
export const AROUND: readonly Town[] = [
  ['Ann Arbor, MI', 42.281, -83.743],
  ['Ashland, KY', 38.478, -82.638],
  ['Buffalo, NY', 42.886, -78.878],
  ['Charleston, WV', 38.35, -81.633],
  ['Chicago, IL', 41.878, -87.63],
  ['Covington, KY', 39.084, -84.509],
  ['Detroit, MI', 42.331, -83.046],
  ['Erie, PA', 42.129, -80.085],
  ['Fort Wayne, IN', 41.079, -85.139],
  ['Huntington, WV', 38.419, -82.445],
  ['Indianapolis, IN', 39.768, -86.158],
  ['Lexington, KY', 38.041, -84.504],
  ['Louisville, KY', 38.253, -85.759],
  ['Morgantown, WV', 39.63, -79.956],
  ['New Castle, PA', 41.004, -80.347],
  ['Parkersburg, WV', 39.267, -81.562],
  ['Pittsburgh, PA', 40.441, -79.996],
  ['Richmond, IN', 39.829, -84.89],
  ['South Bend, IN', 41.676, -86.252],
  ['Weirton, WV', 40.419, -80.59],
  ['Wheeling, WV', 40.064, -80.721],
];
