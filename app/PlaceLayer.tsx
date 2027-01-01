// The layer with the places: a dot for each, or the number of a stop.
import {memo} from 'react';
import {lookOf} from './mapLook.ts';
import {classes, tenth} from './mapView.ts';
import type {PlaceItem} from './mapItems.ts';
type Props = {items: PlaceItem[]; u: number};

export const Dots = memo(function Dots({items, u}: Props) {
  return (
    <>
      {items.map(({id, spot, who, dotted}) => (
        <circle
          key={id}
          className={classes('dot', lookOf(who))}
          cx={tenth(spot[0])}
          cy={tenth(spot[1])}
          r={(5 / u).toFixed(2)}
          style={dotted ? undefined : {display: 'none'}}
        />
      ))}
    </>
  );
});
export const Stops = memo(function Stops({items, u}: Props) {
  // plain dots until there is room for them
  const roomy = u >= 0.5;
  return (
    <g id="stops" fontSize={(11 / u).toFixed(2)}>
      {items.map(({id, spot, number, next, been}) => {
        if (!number) return null;
        const [x, y] = spot.map(tenth);
        return (
          <g key={id} className={classes(next ? 'next' : been && 'been')}>
            <circle cx={x} cy={y} r={((roomy ? 9 : 4.5) / u).toFixed(2)} />
            {roomy && (
              <text x={x} y={y}>
                {number}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
});
