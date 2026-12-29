// The map: a shape for each county, the outline of the open one, near me's circle, dots and starting point, and the line and numbered stops of a trip.
import {memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent} from 'react';
import {HOME, W, chart, circle, fitted, nameSpot, path, tenth, zoomed, type Shape, type XY} from './mapView.ts';
import {onMap, useFingers} from './useFingers.ts';
import {nearest} from './logic.ts';
import {OHIO} from './ohio.ts';
import {nearing} from './places.ts';
import {inOrder, nextOf} from './tripView.ts';
import type {MapActions} from './actions.ts';
import type {Open} from './state.ts';
import type {County, Near, Town} from './types.ts';
import type {Place} from './listView.ts';
export type MapProps = {
  counties: readonly County[]; places: Place[]; towns: readonly Town[]; near: Near; open: Open | null;
  picking: boolean;   // the next tap is the starting point
  fit: number;        // when this changes, near me or the trip is brought into view
  actions: MapActions;
};
const tone = ({visit, friends}: Place) => visit ? 'lit' : friends.length ? 'pal' : '';   // yours, or only a friend's
const names = (...all: (string | false)[]) => all.filter(Boolean).join(' ') || undefined;

export function OhioMap({counties, places, towns, near, open, picking, fit, actions}: MapProps) {
  const svg = useRef<SVGSVGElement>(null), ohio = useMemo(() => chart(counties), [counties]), {H, shapes} = ohio;
  const [view, setView] = useState(HOME), moved = useFingers(svg, H, view, setView), scale = useScale(svg, H), u = scale * view.k;   // u: pixels to a map unit
  const from = nearing(near) && !picking ? near : null, reach = from && from.miles;   // the map goes plain while waiting for a tap
  const ring = useMemo(() => from ? circle(ohio, from) : [], [ohio, from]), start = useMemo(() => from && ohio.toMap(from.lat, from.lng), [ohio, from]), outline = path(ring);
  const loop = useMemo(() => { const at = new Map(shapes.map(s => [s.id, s.dot])); return inOrder(places).map(p => at.get(p.id)!); }, [shapes, places]), trip = loop.length > 0, track = path(loop);   // the stops of the trip that is open
  useLayoutEffect(() => { setView(trip ? fitted(loop, H, [53 / scale, 103 / scale]) : fitted(ring, H)); }, [fit]);   // the zoom buttons are in that corner
  useEffect(() => {   // heard before the card, because the card makes way when this starts
    if (!picking) return; const key = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return; e.preventDefault(); actions.stopPicking(); };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [picking, actions]);
  function tap(e: MouseEvent) {
    if (moved.current) return;
    if (!picking) { const hit = shapes.find(s => s.id === (e.target as SVGElement).dataset.f); if (hit) actions.open(hit.id); return; }
    const {at: [x, y]} = onMap(svg.current!, H, e.clientX, e.clientY), [lat, lng] = ohio.toPlace((x - view.x) / view.k, (y - view.y) / view.k).map(n => +n.toFixed(4)) as [number, number], town = nearest(towns, lat, lng);
    actions.startAt({lat, lng, label: town ? 'your spot near ' + town : 'your spot'});
  }
  const chosen = shapes.find(s => s.id === open?.id);
  function closer() { setView(v => zoomed(v, v.k * 1.8, chosen ? [chosen.centre[0] * v.k + v.x, chosen.centre[1] * v.k + v.y] : [W / 2, H / 2], H)); }   // toward the open county, if there is one
  return <>
    <svg id="map" ref={svg} role="img" aria-label={`Map of Ohio's ${OHIO.counties} counties. The list below has the same counties.`} viewBox={`0 0 ${W} ${H}`} style={{touchAction: view.k > 1.01 ? 'none' : 'pan-y'}} onClick={tap}>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        <Counties shapes={shapes} places={places} reach={reach} trip={trip}/>
        <path id="pick" d={chosen?.outline ?? ''}/>
        {from && <><path id="reachback" d={outline}/><path id="reachline" d={outline}/></>}
        {trip && <><path id="triptrack" d={track}/><path id="tripline" d={track}/><Stops shapes={shapes} places={places} u={u}/></>}
        {!trip && <Dots shapes={shapes} places={places} reach={reach} u={u}/>}
        {start && <circle id="you" cx={tenth(start[0])} cy={tenth(start[1])} r={(8 / u).toFixed(2)}/>}
        <Names shapes={shapes} places={places} reach={reach} trip={trip} start={start} u={u}/>
      </g>
    </svg>
    <div className="zoom">
      <button id="zin" aria-label="Zoom in" disabled={view.k >= 7.99} onClick={closer}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg></button>
      <button id="zout" aria-label="Zoom out" disabled={view.k <= 1.01} onClick={() => setView(v => zoomed(v, v.k / 1.8, [W / 2, H / 2], H))}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12"/></svg></button>
    </div>
  </>;
}
function useScale(svg: {current: SVGSVGElement | null}, H: number) {   // pixels to a map unit, before any zoom
  const [scale, setScale] = useState(.36);
  useLayoutEffect(() => { const map = svg.current!, look = () => setScale(onMap(map, H, 0, 0).u); look(); const size = new ResizeObserver(look); size.observe(map); return () => size.disconnect(); }, [svg, H]);
  return scale;
}

// Each layer is drawn again only when something in it changes, so moving the map redraws none of them.
type Layer = {shapes: Shape[]; places: Place[]; reach: number | null};   // the same counties in the same order. reach: near me's distance, or null when it is not on the map
const inReach = (p: Place, reach: number | null) => reach !== null && p.miles !== null && p.miles <= reach;
const dimmed = (p: Place, reach: number | null, trip: boolean) => trip ? !p.stop : reach !== null && !inReach(p, reach);
const Counties = memo(function Counties({shapes, places, reach, trip}: Layer & {trip: boolean}) {
  return <>{places.map((p, i) => <path key={p.id} d={shapes[i]!.outline} className={names('co', tone(p), dimmed(p, reach, trip) && 'far')} data-f={p.id} fillRule="evenodd"/>)}</>;
});
const Dots = memo(function Dots({shapes, places, reach, u}: Layer & {u: number}) {
  return <>{places.map((p, i) => <circle key={p.id} className={names('dot', tone(p))} cx={tenth(shapes[i]!.dot[0])} cy={tenth(shapes[i]!.dot[1])} r={(5 / u).toFixed(2)} style={inReach(p, reach) ? undefined : {display: 'none'}}/>)}</>;
});
const Stops = memo(function Stops({shapes, places, u}: Omit<Layer, 'reach'> & {u: number}) {   // numbers only when there is room for them
  const next = useMemo(() => nextOf(places)?.id, [places]), roomy = u >= .5;
  return <g id="stops" fontSize={(11 / u).toFixed(2)}>{places.map((p, i) => { if (!p.stop) return null; const [x, y] = shapes[i]!.dot.map(tenth); return <g key={p.id} className={names(p.id === next ? 'next' : p.been && 'been')}><circle cx={x} cy={y} r={((roomy ? 9 : 4.5) / u).toFixed(2)}/>{roomy && <text x={x} y={y}>{p.stop.n}</text>}</g>; })}</g>;
});
const Names = memo(function Names({shapes, places, reach, trip, start, u}: Layer & {trip: boolean; start: XY | null; u: number}) {
  return <g id="names" fontSize={(13 / u).toFixed(2)} style={u >= .8 ? undefined : {display: 'none'}}>{places.map((p, i) => {
    const dotted = !!p.stop || inReach(p, reach), [x, y] = nameSpot(shapes[i]!, dotted, start, u, p.stop ? 18 : undefined); return <text key={p.id} className={names(tone(p))} x={tenth(x)} y={tenth(y)} style={dimmed(p, reach, trip) ? {opacity: .5} : undefined}>{p.county}</text>;
  })}</g>;
});
