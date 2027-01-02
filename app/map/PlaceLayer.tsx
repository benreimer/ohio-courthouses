// The layer with the places: a dot for each, a mark for the ones that have no county to fill, or
// the number of a stop.
import {memo} from 'react';
import {lookOf, type Who} from './mapLook.ts';
import {classes, tenth} from './mapView.ts';
import {spread, type PlaceItem} from './mapItems.ts';
type Props = {items: readonly PlaceItem[]; u: number};

/* ---------- marks ---------- */
// how wide one is on the screen, with its edge, and on the start screen
export const MARK = 20;
export const SMALL = 9;
// White until someone has been, then dark with a check for you, a friend's color for them, and that
// color with a check for both. small: on the start screen, where there is no room for a check
// shape: which list it is on
type MarkProps = {
  shape: NonNullable<PlaceItem['mark']>;
  who: Who;
  spot: readonly [number, number];
  r: number;
  check?: boolean;
};
// how far each corner is from the middle, where a circle has its edge at 1
const DIAMOND = [
  [0, -1.2],
  [1.2, 0],
  [0, 1.2],
  [-1.2, 0],
] as const;
export const ShapeOf = ({shape, spot: [x, y], r}: Pick<MarkProps, 'shape' | 'spot' | 'r'>) =>
  shape === 'circle' ? (
    <circle cx={tenth(x)} cy={tenth(y)} r={r.toFixed(2)} />
  ) : (
    <polygon
      points={DIAMOND.map(([dx, dy]) => `${tenth(x + dx * r)},${tenth(y + dy * r)}`).join(' ')}
    />
  );
export const MarkOf = ({shape, who, spot, r, check = true}: MarkProps) => {
  const [x, y] = spot;
  const line = `M${tenth(x - 0.47 * r)} ${tenth(y + 0.04 * r)}l${tenth(0.33 * r)} ${tenth(0.35 * r)}l${tenth(0.61 * r)} ${tenth(-0.7 * r)}`;
  return (
    <g className={classes('mark', lookOf(who))}>
      <ShapeOf {...{shape, spot, r}} />
      {who.you && check && <path d={line} />}
    </g>
  );
};
export const Marks = memo(function Marks({items, u, small}: Props & {small?: boolean}) {
  const r = ((small ? SMALL : MARK) / 2 - (small ? 0.5 : 1.5)) / u;
  return (
    <g className="marks">
      {items.map(({id, mark, spot, who, faint}) => (
        <g key={id} data-p={id} className={classes(faint && 'far')}>
          {mark && <MarkOf shape={mark} {...{who, spot, r}} check={!small} />}
        </g>
      ))}
    </g>
  );
});

/* ---------- dots and stops ---------- */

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
export const Stops = memo(function Stops({items, u, H}: Props & {H: number}) {
  // plain dots until there is room for them
  const roomy = u >= 0.5;
  const stops = spread(
    items.filter(p => p.number),
    u,
    roomy ? 19.5 : 9,
    H,
  );
  return (
    <g id="stops" fontSize={(11 / u).toFixed(2)}>
      {stops.map(({id, spot, number, next, been}) => {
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
