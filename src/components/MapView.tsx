import { useEffect, useRef, useState } from 'react';
import { LngLatBounds, Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Coordinates, LocatedPerson, RankedPlace } from '../types';
import { personColor, personInitial } from '../lib/colors';
import { formatDuration } from '../lib/fairness';
import { useRoutes } from '../hooks/useRoutes';
import { ShieldShape } from './Shield';

type Props = {
  theme: 'light' | 'dark';
  people: LocatedPerson[];
  ranked: RankedPlace[];
  selectedId?: string;
  onSelect: (id: string) => void;
};

// OpenFreeMap: free, modern vector map styles made from OpenStreetMap data. No API key.
// "Liberty" looks a lot like Google Maps; "Dark" is for night mode.
const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
const DEFAULT_CENTER: [number, number] = [-74.45, 40.5]; // [lon, lat]: central New Jersey
const PANEL_SPACE = 460; // on wide screens the panel covers the left side of the map
const WIDE = 820;        // matches the CSS breakpoint

/**
 * The map. MapLibre (an open-source map library) draws the street map and handles
 * dragging, zooming and pinching. On top of it we draw our own SVG layer: everyone's
 * route shield, the routes, the other options, and the green "spot sign".
 */
export default function MapView({ theme, people, ranked, selectedId, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [, setFrame] = useState(0); // bumped whenever the map moves, so the overlay redraws
  const [size, setSize] = useState({ w: 0, h: 0 });
  const userMoved = useRef(false);
  const refit = useRef<(animate: boolean) => void>(() => {});
  const selected = ranked.find(r => r.place.id === selectedId);
  const routes = useRoutes(people, selected?.place);

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = new MapLibreMap({
      container,
      style: STYLES[theme],
      center: DEFAULT_CENTER,
      zoom: 9.5,
      dragRotate: false,        // keep north up, like a simple street map
      pitchWithRotate: false,
      attributionControl: { compact: true },
    });
    map.touchZoomRotate.disableRotation();
    map.on('load', () => setReady(true));
    map.on('move', () => setFrame(f => f + 1));
    // Remember when the person moves the map themselves (events from code have no originalEvent).
    map.on('movestart', e => { if ('originalEvent' in e && e.originalEvent) userMoved.current = true; });

    // If the page was laid out while hidden, the map can start at a default 400×300 size.
    // Watch the box and resize the map to fill it; re-frame the results unless the user has moved the map.
    const observer = new ResizeObserver(() => {
      map.resize();
      setSize({ w: container.clientWidth, h: container.clientHeight });
      if (!userMoved.current) refit.current(false);
    });
    observer.observe(container);
    mapRef.current = map;
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // The theme is handled by the effect below; creating the map again would lose the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Day / night: swap the map style.
  useEffect(() => {
    mapRef.current?.setStyle(STYLES[theme]);
  }, [theme]);

  // After a search, zoom to show everyone and every option, in the part of the screen
  // the panel doesn't cover.
  const fitAll = (animate = true) => {
    const map = mapRef.current;
    if (!map) return;
    userMoved.current = false;
    const points: Coordinates[] = [...people, ...ranked.map(r => r.place)];
    if (points.length === 0) return;
    const bounds = new LngLatBounds();
    points.forEach(p => bounds.extend([p.lon, p.lat]));
    const wide = (containerRef.current?.clientWidth ?? 0) >= WIDE;
    const pad = wide ? 80 : 36;
    map.fitBounds(bounds, {
      padding: { top: pad, bottom: pad, left: (wide ? PANEL_SPACE : 0) + pad, right: pad + 64 },
      maxZoom: 16,
      duration: animate ? 900 : 0,
    });
  };
  refit.current = fitAll; // the resize watcher always calls the latest version
  useEffect(() => {
    if (ready) fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, people, ranked]);

  // ---------- Our overlay, positioned with map.project() (lat/lon -> screen pixels) ----------
  const map = mapRef.current;
  const project = (p: Coordinates) => {
    const pt = map!.project([p.lon, p.lat]);
    return { x: pt.x, y: pt.y };
  };
  const roadPath = (person: LocatedPerson) => {
    if (!selected) return '';
    const pts = routes[person.id] ?? [person, selected.place];
    return pts.map((p, i) => {
      const { x, y } = project(p);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  };
  const target = map && selected ? project(selected.place) : null;
  const zoomBy = (delta: number) => map?.easeTo({ zoom: map.getZoom() + delta, duration: 250 });

  return (
    <div className="map">
      <div ref={containerRef} className="map-canvas" />

      {map && size.w > 0 && (
        <svg className="map-overlay" width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`}
          role="img" aria-label={selected ? `Map of everyone's route to ${selected.place.name}` : 'Street map'}>
          {selected && people.map(p => (
            <path key={`c-${p.id}`} d={roadPath(p)} className="route-casing" />
          ))}
          {selected && people.map((p, i) => (
            <path key={`r-${p.id}`} d={roadPath(p)} stroke={personColor(i)}
              className={routes[p.id] ? 'route' : 'route pending'} />
          ))}

          {ranked.map(r => {
            if (r.place.id === selectedId) return null;
            const p = project(r.place);
            return (
              <circle key={r.place.id} cx={p.x} cy={p.y} r="6.5" className="map-option"
                onClick={() => onSelect(r.place.id)}>
                <title>{r.place.name}</title>
              </circle>
            );
          })}

          {people.map((person, i) => {
            const p = project(person);
            return (
              <g key={person.id} transform={`translate(${p.x - 16} ${p.y - 17})`}>
                <ShieldShape color={personColor(i)} label={personInitial(person.name, i)} />
                <text x="37" y="21" className="map-person-name">{person.name || `Person ${i + 1}`}</text>
              </g>
            );
          })}
        </svg>
      )}

      {selected && target && (
        // The one loud thing on the map: a small highway sign on a post marking the spot.
        <div className="spot-sign" style={{ left: target.x, top: target.y }} key={selected.place.id}>
          <div className="spot-plate">
            <strong>{selected.place.name}</strong>
            <span>Longest drive {formatDuration(selected.maxTime)}</span>
          </div>
          <div className="spot-post" />
        </div>
      )}

      <div className="map-controls">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1)}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(-1)}>−</button>
        {(people.length > 0 || ranked.length > 0) && (
          <button type="button" className="fit" onClick={() => fitAll()}>Show everyone</button>
        )}
      </div>
    </div>
  );
}
