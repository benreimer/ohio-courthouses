// The top layer of the map: the names of the counties once there is room for them, and how many
// friends have been where it is more than one. Both make way for the dots and the numbers.
import {memo} from 'react';
import {lookOf} from './mapLook.ts';
import {classes, friendsSpot, nameSpot, tenth, type XY} from './mapView.ts';
import type {NameItem} from './mapItems.ts';
type Props = {items: NameItem[]; u: number};

// there is room for names
const named = (u: number) => u >= 0.8;
export const FriendCounts = memo(function FriendCounts({items, u}: Props) {
  const roomy = named(u);
  return (
    <g id="several" fontSize={((roomy ? 11 : 9.5) / u).toFixed(2)}>
      {items.map(item => {
        if (!item.friends) return null;
        const [x, y] = friendsSpot(item, {dotted: item.dotted, named: roomy}, u).map(tenth);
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
export const Names = memo(function Names({items, u, start}: Props & {start: XY | null}) {
  return (
    <g id="names" fontSize={(13 / u).toFixed(2)} style={named(u) ? undefined : {display: 'none'}}>
      {items.map(item => {
        const {id, name, who, faint, dotted, number, friends} = item;
        const up = number || friends ? 18 : undefined;
        const [x, y] = nameSpot(item, number || dotted, start, u, up, !!friends);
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
