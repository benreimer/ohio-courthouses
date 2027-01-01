// The layer with what the search draws between the counties and the places: a circle, or a line
// along the road with a letter at each end.
import {markSpot, tenth, type XY} from './mapView.ts';

export const Circle = ({outline}: {outline: string}) => (
  <>
    <path id="reachback" d={outline} />
    <path id="reachline" d={outline} />
  </>
);
export const RoadLine = ({line}: {line: string}) => (
  <>
    <path id="triptrack" d={line} />
    <path id="tripline" d={line} />
  </>
);
type Mark = {mark: string; spot: XY};
// below the numbers and dots, because a courthouse is often right there
export const EndMarks = ({ends, u}: {ends: Mark[]; u: number}) => (
  <g id="ends" fontSize={(11 / u).toFixed(2)}>
    {ends.map(({mark, spot}) => {
      const [x, y] = markSpot(spot, u).map(tenth);
      return (
        <g key={mark}>
          <circle cx={tenth(spot[0])} cy={tenth(spot[1])} r={(3.5 / u).toFixed(2)} />
          <rect
            x={(+x! - 8 / u).toFixed(1)}
            y={(+y! - 8 / u).toFixed(1)}
            width={(16 / u).toFixed(2)}
            height={(16 / u).toFixed(2)}
            rx={(4 / u).toFixed(2)}
          />
          <text x={x} y={y}>
            {mark}
          </text>
        </g>
      );
    })}
  </g>
);
// the spot in the middle of the circle. Above the dots
export const Middle = ({spot, u}: {spot: XY; u: number}) => (
  <circle id="you" cx={tenth(spot[0])} cy={tenth(spot[1])} r={(8 / u).toFixed(2)} />
);
