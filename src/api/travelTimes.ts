import type { Coordinates, OsrmRouteResponse, OsrmTableResponse } from '../types';
import { ApiError, fetchFromAny } from './http';

// OSRM = open-source routing engine. Its "table" service returns the driving time
// from every source to every destination in ONE request. No API key.
// Demo server policy: at most 1 request per second, non-commercial use.
// The second server (run by FOSSGIS for OpenStreetMap) is a backup with the same API.
const OSRM_SERVERS = ['https://router.project-osrm.org', 'https://routing.openstreetmap.de/routed-car'];

/**
 * Returns a matrix: result[personIndex][placeIndex] = driving seconds (or null if no route).
 */
export async function getTravelTimes(
  origins: Coordinates[],
  destinations: Coordinates[],
  signal?: AbortSignal
): Promise<(number | null)[][]> {
  // OSRM wants "lon,lat" pairs joined by ";" — longitude first!
  const all = [...origins, ...destinations];
  const coords = all.map(c => `${c.lon.toFixed(6)},${c.lat.toFixed(6)}`).join(';');
  const sources = origins.map((_, i) => i).join(';');
  const dests = destinations.map((_, i) => i + origins.length).join(';');

  const path = `/table/v1/driving/${coords}?sources=${sources}&destinations=${dests}&annotations=duration`;
  const data = await fetchFromAny<OsrmTableResponse>(
    OSRM_SERVERS.map(server => server + path), 'The travel-time service', {}, signal);

  if (data.code !== 'Ok' || !data.durations) {
    throw new ApiError(`The travel-time service couldn't route these places (${data.message ?? data.code}).`);
  }
  return data.durations;
}

/**
 * The actual driving route from one point to another, as a list of points along the roads.
 * Used only to draw the roads on the map.
 */
export async function getRoute(from: Coordinates, to: Coordinates, signal?: AbortSignal): Promise<Coordinates[]> {
  const coords = [from, to].map(c => `${c.lon.toFixed(6)},${c.lat.toFixed(6)}`).join(';');
  const path = `/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const data = await fetchFromAny<OsrmRouteResponse>(
    OSRM_SERVERS.map(server => server + path), 'The route service', {}, signal);

  const route = data.routes?.[0];
  if (data.code !== 'Ok' || !route) throw new ApiError("Couldn't draw this route.");
  return route.geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
}
