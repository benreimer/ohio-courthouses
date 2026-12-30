// What is only true of Ohio, and was written down in more than one place. A second state
// would get a file like this one.
type Range = readonly [least: number, most: number];
// lat and lng: close enough to start from, which is Ohio and a good way around it
export const OHIO: {counties: number; lat: Range; lng: Range} = {
  counties: 88,
  lat: [36, 45],
  lng: [-90, -75],
};
