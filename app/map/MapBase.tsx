// The map without anything on it: how far it is zoomed in, which part is in view, fingers, taps and
// the two buttons. It doesn't know what the layers on it show. Each layer says where its things are
// in units of the map, and only asks how big a pixel is.
import {useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode} from 'react';
import {HOME, W, zoomed, type View, type XY} from './mapView.ts';
import {onMap, useFingers} from './useFingers.ts';

export type MapBaseProps = {
  H: number; // how tall it is. It is always W wide
  'aria-label': string;
  fit: number; // when this changes, what there is to see is brought into view
  toSee: (scale: number) => View; // scale: pixels to a map unit, before any zoom
  aim: XY | null; // what the button for zooming in goes toward, or the middle
  // on: what is drawn there. u: pixels to a map unit at that moment
  onTap: (spot: XY, on: SVGElement, u: number) => void;
  children: (u: number) => ReactNode; // the layers, from the bottom up. u: pixels to a map unit
};

export function MapBase({H, fit, toSee, aim, onTap, children, 'aria-label': name}: MapBaseProps) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState(HOME);
  const moved = useFingers(svg, H, view, setView);
  const u = useScale(svg, H) * view.k;
  useLayoutEffect(() => {
    // as it is now, because the map may have only just been drawn
    setView(toSee(onMap(svg.current!, H, 0, 0).u));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- turning the phone keeps your zoom
  }, [fit]);
  function tap(e: MouseEvent) {
    if (moved.current) return;
    const {
      at: [x, y],
    } = onMap(svg.current!, H, e.clientX, e.clientY);
    onTap([(x - view.x) / view.k, (y - view.y) / view.k], e.target as SVGElement, u);
  }
  const closer = () => {
    setView(v =>
      zoomed(v, v.k * 1.8, aim ? [aim[0] * v.k + v.x, aim[1] * v.k + v.y] : [W / 2, H / 2], H),
    );
  };
  // moving the map doesn't draw what is on it again
  const layers = useMemo(() => children(u), [children, u]);
  return (
    <>
      <svg
        id="map"
        ref={svg}
        role="img"
        aria-label={name}
        viewBox={`0 0 ${W} ${H}`}
        style={{touchAction: view.k > 1.01 ? 'none' : 'pan-y'}}
        onClick={tap}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>{layers}</g>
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
