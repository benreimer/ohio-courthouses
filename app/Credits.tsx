// Where the roads and the drive times come from. The people who make them ask for this to be
// readable without a tap.
const MapData = () => (
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
    OpenStreetMap
  </a>
);
// for the trips that come with the app
export const TripCredit = () => (
  <>
    Route data from <MapData />.
  </>
);
// for what the route service answers. It also asks for a place to report a mistake
export const RoadCredit = () => (
  <>
    Routes from{' '}
    <a href="https://map.project-osrm.org/about.html" target="_blank" rel="noopener">
      FOSSGIS
    </a>
    , with data from <MapData />.{' '}
    <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">
      Report a map error
    </a>
  </>
);
