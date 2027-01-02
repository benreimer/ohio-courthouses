// The top layer of the map: the names of the counties once there is room for them, and how many
// friends have been where it is more than one. Both make way for the dots and the numbers.
import {memo} from 'react';
import {lookOf} from './mapLook.ts';
import {classes, namesFit, nameSpot, tenth, type XY} from './mapView.ts';
import type {CountItem, LaidName} from './mapItems.ts';

export const FriendCounts = memo(function FriendCounts({
  items,
  u,
}: {
  items: readonly CountItem[];
  u: number;
}) {
  const roomy = namesFit(u);
  return (
    <g id="several" fontSize={((roomy ? 11 : 9.5) / u).toFixed(2)}>
      {items.map(item => {
        const [x, y] = item.spot.map(tenth);
        return (
          <g key={item.id} data-n={item.id} style={item.faint ? {opacity: 0.5} : undefined}>
            <circle cx={x} cy={y} r={((roomy ? 9 : 7) / u).toFixed(2)} />
            <text x={x} y={y}>
              {item.friends}
            </text>
          </g>
        );
      })}
    </g>
  );
});
// start: a spot that a name makes way for, too
type NamesProps = {items: readonly LaidName[]; u: number; start: XY | null};
export const Names = memo(function Names({items, u, start}: NamesProps) {
  return (
    <g
      id="names"
      fontSize={(13 / u).toFixed(2)}
      style={namesFit(u) ? undefined : {display: 'none'}}
    >
      {items.map(({id, name, middle, above, who, faint, dotted, number, friends, stands}) => {
        // a dot alone is smaller than a mark or a number
        const alone = dotted && !number && !friends && stands.length < 2;
        const spots = {middle, spot: above ?? middle};
        const [x, y] = nameSpot(spots, !!above, start, u, alone ? 15 : 18, !!friends);
        return (
          <text
            key={id}
            className={classes(lookOf(who))}
            x={tenth(x)}
            y={tenth(y)}
            style={faint ? {opacity: 0.5} : undefined}
          >
            {name}
          </text>
        );
      })}
    </g>
  );
});
