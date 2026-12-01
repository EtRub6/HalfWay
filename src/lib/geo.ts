import type { Coordinates } from '../types';

/** The average point of everyone's location. Good enough as a search center at city scale. */
export function centerOf(points: Coordinates[]): Coordinates {
  const lat = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const lon = points.reduce((sum, p) => sum + p.lon, 0) / points.length;
  return { lat, lon };
}

/** Straight-line distance in meters (haversine formula). */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The farthest anyone is from the center, used to size the search area. */
export function spreadRadius(center: Coordinates, points: Coordinates[]): number {
  return Math.max(...points.map(p => distanceMeters(center, p)));
}
