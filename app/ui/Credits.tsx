// Where the roads and the drive times come from. The people who make them ask for their name and
// their license, readable without a tap or scrolling: https://www.openstreetmap.org/copyright
const MapData = ({who = 'OpenStreetMap'}) => (
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
    {who}
  </a>
);
const LICENSE = 'under the Open Database License';
// right below a map with a road or a trip on it. The county lines are the State of Ohio's
export const MapCredit = () => (
  <p id="credit">
    Route data © <MapData who="OpenStreetMap contributors" />
  </p>
);
// for the trips that come with the app
export const TripCredit = () => (
  <>
    Route data from <MapData />, {LICENSE}.
  </>
);
// for what the route service answers. It also asks for a place to report a mistake
export const RoadCredit = () => (
  <>
    Routes from{' '}
    <a href="https://map.project-osrm.org/about.html" target="_blank" rel="noopener">
      FOSSGIS
    </a>
    , with data from <MapData />, {LICENSE}.{' '}
    <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">
      Report a map error
    </a>
  </>
);
