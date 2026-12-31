// The map: a shape for each county, the outline of the open one, and what the search draws: a
// circle with its dots and the spot in the middle, or a line with its numbers and its two ends.
import {memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent} from 'react';
import {
  chart,
  circle,
  fillOf,
  fitted,
  friendsSpot,
  HOME,
  markSpot,
  nameSpot,
  onEdge,
  openPath,
  path,
  roadEnd,
  tenth,
  W,
  zoomed,
  type Shape,
  type XY,
} from './mapView.ts';
import {onMap, useFingers} from './useFingers.ts';
import {OHIO} from './ohio.ts';
import type {MapActions} from './actions.ts';
import type {County, Open} from './types.ts';
import type {Place} from './places.ts';
import type {Search} from './search.ts';
export type MapProps = {
  counties: readonly County[];
  places: Place[];
  search: Search;
  open: Open | null;
  picking: boolean; // the next tap is the starting point
  fit: number; // when this changes, what the search draws is brought into view
  actions: MapActions;
};
const names = (...all: (string | false)[]) => all.filter(Boolean).join(' ') || undefined;

export function OhioMap({counties, places, search, open, picking, fit, actions}: MapProps) {
  const svg = useRef<SVGSVGElement>(null);
  const ohio = useMemo(() => chart(counties), [counties]);
  const {H, shapes} = ohio;
  const [view, setView] = useState(HOME);
  const moved = useFingers(svg, H, view, setView);
  const scale = useScale(svg, H);
  const u = scale * view.k; // u: pixels to a map unit
  const {circle: around, stops, road, marks} = search.map;
  const ring = useMemo(() => (around ? circle(ohio, around) : []), [ohio, around]);
  const start = useMemo(() => around && ohio.toMap(around.lat, around.lng), [ohio, around]);
  const outline = path(ring);
  const loop = useMemo(() => {
    const at = new Map(shapes.map(s => [s.id, s.dot]));
    return stops.map(id => at.get(id)!);
  }, [shapes, stops]);
  const along = useMemo(() => road.map(p => ohio.toMap(...p)), [ohio, road]);
  const ends = useMemo(
    () =>
      marks.map(({mark, at}) => {
        const from = mark === 'A' ? along : along.toReversed();
        return {mark, spot: roadEnd(ohio.toMap(...at), from, H)};
      }),
    [ohio, marks, along, H],
  );
  const track = useMemo(() => (along.length ? openPath(along) : path(loop)), [along, loop]);
  useLayoutEffect(() => {
    // as it is now, because the map may have only just been drawn
    const scale = onMap(svg.current!, H, 0, 0).u;
    // the zoom buttons are in that corner, and would hide a number
    const room = 30 / scale; // for the letter beside each end
    const sides = ends.flatMap(({spot: [x, y]}): XY[] => [
      [x - room, y],
      [x + room, y],
    ]);
    const drawn = [...loop, ...along.map(p => onEdge(p, H))];
    // the ends alone are only there while another one is picked, from anywhere on the map
    setView(
      drawn.length > 1
        ? fitted([...drawn, ...sides], H, [53 / scale, 103 / scale])
        : fitted(ring, H),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- turning the phone keeps your zoom
  }, [fit]);
  useEffect(() => {
    // heard before the card, because the card makes way when this starts
    if (!picking) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]'))
        return;
      e.preventDefault();
      actions.stopPicking();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [picking, actions]);
  function tap(e: MouseEvent) {
    if (moved.current) return;
    if (!picking) {
      const hit = shapes.find(s => s.id === (e.target as SVGElement).dataset.f);
      if (hit) actions.open(hit.id);
      return;
    }
    const {
      at: [x, y],
    } = onMap(svg.current!, H, e.clientX, e.clientY);
    const [lat, lng] = ohio
      .toPlace((x - view.x) / view.k, (y - view.y) / view.k)
      .map(n => +n.toFixed(4)) as [number, number];
    actions.startAt({lat, lng});
  }
  const chosen = shapes.find(s => s.id === open?.id);
  // toward the open county, if there is one
  function closer() {
    setView(v =>
      zoomed(
        v,
        v.k * 1.8,
        chosen ? [chosen.centre[0] * v.k + v.x, chosen.centre[1] * v.k + v.y] : [W / 2, H / 2],
        H,
      ),
    );
  }
  return (
    <>
      <svg
        id="map"
        ref={svg}
        role="img"
        aria-label={`Map of Ohio's ${OHIO.counties} counties. The list below has the same counties.`}
        viewBox={`0 0 ${W} ${H}`}
        style={{touchAction: view.k > 1.01 ? 'none' : 'pan-y'}}
        onClick={tap}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <Stripes places={places} u={u} />
          <Counties shapes={shapes} places={places} search={search} />
          <path id="pick" d={chosen?.outline ?? ''} />
          {around && (
            <>
              <path id="reachback" d={outline} />
              <path id="reachline" d={outline} />
            </>
          )}
          {track && (
            <>
              <path id="triptrack" d={track} />
              <path id="tripline" d={track} />
            </>
          )}
          {/* below the numbers and dots, because a courthouse is often right there */}
          {ends.length > 0 && (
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
          )}
          {loop.length > 0 ? (
            <>
              <Numbers shapes={shapes} places={places} search={search} u={u} />
            </>
          ) : (
            <>
              <Dots shapes={shapes} places={places} search={search} u={u} />
              <Several shapes={shapes} places={places} search={search} u={u} />
            </>
          )}
          {start && (
            <circle id="you" cx={tenth(start[0])} cy={tenth(start[1])} r={(8 / u).toFixed(2)} />
          )}
          <Names shapes={shapes} places={places} search={search} start={start} u={u} />
        </g>
      </svg>
      <div className="zoom">
        <button id="zin" aria-label="Zoom in" disabled={view.k >= 7.99} onClick={closer}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 4v12M4 10h12" />
          </svg>
        </button>
        <button
          id="zout"
          aria-label="Zoom out"
          disabled={view.k <= 1.01}
          onClick={() => setView(v => zoomed(v, v.k / 1.8, [W / 2, H / 2], H))}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 10h12" />
          </svg>
        </button>
      </div>
    </>
  );
}
function useScale(svg: {current: SVGSVGElement | null}, H: number) {
  // pixels to a map unit, before any zoom
  const [scale, setScale] = useState(0.36);
  useLayoutEffect(() => {
    const map = svg.current!;
    const look = () => setScale(onMap(map, H, 0, 0).u);
    look();
    const size = new ResizeObserver(look);
    size.observe(map);
    return () => size.disconnect();
  }, [svg, H]);
  return scale;
}

// Each layer is drawn again only when something in it changes, so
// moving the map redraws none of them.
// the same counties in the same order
type Layer = {shapes: Shape[]; places: Place[]; search: Search};
const dotted = (p: Place, {map, includes}: Search) => map.dots && includes(p);
// there is room for names
const named = (u: number) => u >= 0.8;
// How many friends have been, if it is more than one. Not beside stops, which have numbers too
const several = (p: Place, {map}: Search) => (map.stops.length ? '' : fillOf(p).number);
// What the counties you share are filled with. As wide on the screen however far it is zoomed in
const Stripes = memo(function Stripes({places, u}: {places: Place[]; u: number}) {
  const used = [...new Set(places.map(p => fillOf(p).stripes))].filter(Boolean);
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
const Counties = memo(function Counties({shapes, places, search}: Layer) {
  return (
    <>
      {places.map((p, i) => {
        const {look, stripes} = fillOf(p);
        return (
          <path
            key={p.id}
            d={shapes[i]!.outline}
            className={names('co', look, !search.includes(p) && 'far')}
            style={stripes ? {fill: `url(#both-${stripes})`} : undefined}
            data-f={p.id}
            fillRule="evenodd"
          />
        );
      })}
    </>
  );
});
const Dots = memo(function Dots({shapes, places, search, u}: Layer & {u: number}) {
  return (
    <>
      {places.map((p, i) => (
        <circle
          key={p.id}
          className={names('dot', fillOf(p).look)}
          cx={tenth(shapes[i]!.dot[0])}
          cy={tenth(shapes[i]!.dot[1])}
          r={(5 / u).toFixed(2)}
          style={dotted(p, search) && !several(p, search) ? undefined : {display: 'none'}}
        />
      ))}
    </>
  );
});
const Several = memo(function Several({shapes, places, search, u}: Layer & {u: number}) {
  const roomy = named(u);
  return (
    <g id="several" fontSize={((roomy ? 11 : 9.5) / u).toFixed(2)}>
      {places.map((p, i) => {
        const number = several(p, search);
        if (!number) return null;
        const [x, y] = friendsSpot(shapes[i]!, {dotted: dotted(p, search), named: roomy}, u).map(
          tenth,
        );
        return (
          <g key={p.id} data-n={p.id} style={search.includes(p) ? undefined : {opacity: 0.5}}>
            <circle cx={x} cy={y} r={((roomy ? 9 : 7) / u).toFixed(2)} />
            <text x={x} y={y}>
              {number}
            </text>
          </g>
        );
      })}
    </g>
  );
});
const Numbers = memo(function Numbers({shapes, places, search, u}: Layer & {u: number}) {
  // plain dots until there is room for them
  const roomy = u >= 0.5;
  return (
    <g id="stops" fontSize={(11 / u).toFixed(2)}>
      {places.map((p, i) => {
        const number = search.number(p);
        if (!number) return null;
        const [x, y] = shapes[i]!.dot.map(tenth);
        return (
          <g key={p.id} className={names(p.id === search.map.next ? 'next' : p.been && 'been')}>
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
const Names = memo(function Names({
  shapes,
  places,
  search,
  start,
  u,
}: Layer & {start: XY | null; u: number}) {
  return (
    <g id="names" fontSize={(13 / u).toFixed(2)} style={named(u) ? undefined : {display: 'none'}}>
      {places.map((p, i) => {
        const number = search.number(p);
        const pals = several(p, search);
        const [x, y] = nameSpot(
          shapes[i]!,
          !!number || dotted(p, search),
          start,
          u,
          number || pals ? 18 : undefined,
          !!pals,
        );
        return (
          <text
            key={p.id}
            className={names(fillOf(p).look)}
            x={tenth(x)}
            y={tenth(y)}
            style={search.includes(p) ? undefined : {opacity: 0.5}}
          >
            {p.county}
          </text>
        );
      })}
    </g>
  );
});
