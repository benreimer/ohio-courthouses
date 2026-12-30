// Moves and zooms the map with a finger, two fingers, a mouse, or the wheel with Ctrl.
import {useEffect, useRef, type RefObject} from 'react';
import {pinched, shifted, W, zoomed, type View, type XY} from './mapView.ts';

// Where on the map a point on the screen is, before any zoom. u: pixels to a map unit
export function onMap(map: Element, H: number, x: number, y: number): {at: XY; u: number} {
  const b = map.getBoundingClientRect();
  const u = Math.min(b.width / W, b.height / H) || 0.36;
  return {
    at: [(x - b.left - (b.width - W * u) / 2) / u, (y - b.top - (b.height - H * u) / 2) / u],
    u,
  };
}
export function useFingers(
  svg: RefObject<SVGSVGElement | null>,
  H: number,
  view: View,
  setView: (next: (v: View) => View) => void,
) {
  const moved = useRef(false);
  const latest = useRef(view); // moved: that was not a tap
  useEffect(() => {
    latest.current = view;
  });
  useEffect(() => {
    const map = svg.current!;
    const down = new Map<number, XY>();
    const off = new AbortController();
    const {signal} = off;
    let start: XY = [0, 0];
    map.addEventListener(
      'pointerdown',
      e => {
        if (!down.size) {
          moved.current = false;
          start = [e.clientX, e.clientY];
        }
        down.set(e.pointerId, [e.clientX, e.clientY]);
      },
      {signal},
    );
    map.addEventListener(
      'pointermove',
      e => {
        const was = down.get(e.pointerId);
        const now: XY = [e.clientX, e.clientY];
        if (!was) return;
        // it was let go where the page couldn't hear it
        if (e.pointerType === 'mouse' && !e.buttons) {
          down.delete(e.pointerId);
          return;
        }
        down.set(e.pointerId, now);
        const spot = (p: XY) => onMap(map, H, ...p).at;
        const a = spot(was);
        const b = spot(now);
        if (down.size === 1) {
          if (!moved.current && Math.hypot(now[0] - start[0], now[1] - start[1]) > 7) {
            moved.current = true;
            if (latest.current.k > 1)
              try {
                map.setPointerCapture(e.pointerId);
              } catch {
                /* the finger has already gone */
              }
          }
          if (moved.current) setView(v => (v.k > 1 ? shifted(v, b[0] - a[0], b[1] - a[1], H) : v));
        } else if (down.size === 2) {
          moved.current = true;
          const other = spot([...down].find(([id]) => id !== e.pointerId)![1]);
          setView(v => pinched(v, [a, other], [b, other], H));
        }
      },
      {signal},
    );
    for (const up of ['pointerup', 'pointercancel'] as const)
      addEventListener(
        up,
        e => {
          down.delete(e.pointerId);
        },
        {signal},
      );
    // the browser's own way with a mouse: it would select text, then drag that instead of the map
    for (const own of ['selectstart', 'dragstart'])
      map.addEventListener(
        own,
        e => {
          e.preventDefault();
        },
        {signal},
      );
    // or else the page zooms
    map.addEventListener(
      'touchmove',
      e => {
        if (e.touches.length > 1) e.preventDefault();
      },
      {passive: false, signal},
    );
    map.addEventListener(
      'wheel',
      e => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const {at} = onMap(map, H, e.clientX, e.clientY);
        setView(v => zoomed(v, v.k * Math.exp(-e.deltaY / 180), at, H));
      },
      {passive: false, signal},
    );
    return () => off.abort();
  }, [svg, H, setView]);
  return moved;
}
