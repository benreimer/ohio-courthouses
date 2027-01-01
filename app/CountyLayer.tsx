// The lowest layer of the map: every county, filled to show who has been, and the outline of the
// one that is open.
import {memo} from 'react';
import {lookOf, stripesOf} from './mapLook.ts';
import {classes} from './mapView.ts';
import type {CountyItem} from './mapItems.ts';

// What the counties you share are filled with. As wide on the screen however far it is zoomed in
export const Stripes = memo(function Stripes({items, u}: {items: CountyItem[]; u: number}) {
  const used = [...new Set(items.map(c => stripesOf(c.who)))].filter(Boolean);
  return (
    <defs>
      {used.map(color => (
        <pattern
          key={color}
          id={`both-${color}`}
          patternUnits="userSpaceOnUse"
          width="8"
          height="8"
          patternTransform={`scale(${(1 / u).toFixed(4)}) rotate(45)`}
        >
          <rect className="lit" width="8" height="8" />
          <rect className={color} width="4" height="8" />
        </pattern>
      ))}
    </defs>
  );
});
export const Counties = memo(function Counties({items}: {items: CountyItem[]}) {
  return (
    <>
      {items.map(({id, outline, who, faint}) => {
        const stripes = stripesOf(who);
        return (
          <path
            key={id}
            d={outline}
            className={classes('co', lookOf(who), faint && 'far')}
            style={stripes ? {fill: `url(#both-${stripes})`} : undefined}
            data-f={id}
            fillRule="evenodd"
          />
        );
      })}
    </>
  );
});
export const Picked = ({outline}: {outline: string}) => <path id="pick" d={outline} />;
