import type { Coordinates, NominatimPlace, OverpassElement, OverpassResponse, Place, PlaceKind } from '../types';
import { ApiError, fetchFastest, fetchJson, wait } from './http';
import { DAY, readCache, writeCache } from '../lib/cache';

// Overpass = a search API over OpenStreetMap data ("all restaurants within 2 km of here"). No API key.
// Several volunteer-run servers host the same API with the same data, and their speed varies
// a lot (2 s on one, 15 s on another for the same query). We ask them all at once and use the
// first answer.
//
// Backup: if every Overpass server is down or slower than 8 s, we ask Nominatim instead
// (OpenStreetMap's own search). It returns at most 40 places per type, one type per second,
// but it's very reliable.
const OVERPASS_TIMEOUT_MS = 8000;
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OVERPASS_SERVERS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

/**
 * Builds an Overpass QL query for named places of the chosen kinds around a point.
 * Overpass returns results in ID order, not by distance, so we ask for plenty (400)
 * and pick the closest ones ourselves afterwards.
 */
function buildQuery(center: Coordinates, radiusMeters: number, kinds: PlaceKind[]): string {
  const kindPattern = kinds.join('|');
  const around = `(around:${Math.round(radiusMeters)},${center.lat},${center.lon})`;
  return `
    [out:json][timeout:20];
    (
      node["amenity"~"^(${kindPattern})$"]["name"]${around};
      way["amenity"~"^(${kindPattern})$"]["name"]${around};
    );
    out center 400;
  `;
}

export function toPlace(el: OverpassElement): Place | null {
  // Nodes carry lat/lon directly; buildings (ways) give us their center point instead.
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  const name = el.tags?.name;
  if (lat === undefined || lon === undefined || !name) return null;

  const tags = el.tags ?? {};
  // Skip places OpenStreetMap marks as shut down.
  if (tags.disused === 'yes' || tags.end_date || /^(closed|off)$/i.test(tags.opening_hours ?? '')) return null;
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  const address = [street, tags['addr:city']].filter(Boolean).join(', ');

  return {
    id: `${el.type}/${el.id}`,
    name,
    lat,
    lon,
    kind: tags.amenity as PlaceKind,
    cuisine: tags.cuisine?.split(';').map(c => c.replace(/_/g, ' ')).join(', '),
    address: address || undefined,
    postcode: tags['addr:postcode'],
    openingHours: tags.opening_hours,
  };
}

/** Converts one Nominatim search result into our Place shape. */
function nominatimToPlace(r: NominatimPlace): Place | null {
  const tags = r.extratags ?? {};
  if (!r.name || tags.disused === 'yes' || tags.end_date || /^(closed|off)$/i.test(tags.opening_hours ?? '')) return null;
  const a = r.address ?? {};
  const street = [a.house_number, a.road].filter(Boolean).join(' ');
  const town = a.city ?? a.town ?? a.village;
  return {
    id: `${r.osm_type}/${r.osm_id}`,
    name: r.name,
    lat: Number(r.lat),
    lon: Number(r.lon),
    kind: r.type as PlaceKind,
    cuisine: tags.cuisine?.split(';').map(c => c.replace(/_/g, ' ')).join(', '),
    address: [street, town].filter(Boolean).join(', ') || undefined,
    postcode: a.postcode,
    openingHours: tags.opening_hours,
  };
}

/** Backup search: one Nominatim request per place type, inside a box around the center. */
async function searchNominatim(
  center: Coordinates, radiusMeters: number, kinds: PlaceKind[], signal?: AbortSignal
): Promise<Place[]> {
  const dLat = radiusMeters / 111_320;
  const dLon = radiusMeters / (111_320 * Math.cos((center.lat * Math.PI) / 180));
  const viewbox = [center.lon - dLon, center.lat + dLat, center.lon + dLon, center.lat - dLat].join(',');
  const places: Place[] = [];
  for (const [i, kind] of kinds.entries()) {
    await wait(i === 0 ? 0 : 1100, signal); // Nominatim's rule: 1 request per second
    const params = new URLSearchParams({
      amenity: kind, viewbox, bounded: '1', limit: '40',
      format: 'jsonv2', extratags: '1', addressdetails: '1',
    });
    const results = await fetchJson<NominatimPlace[]>(`${NOMINATIM}?${params}`, 'The restaurant search', { signal });
    for (const r of results) {
      const place = nominatimToPlace(r);
      if (place) places.push(place);
    }
  }
  return places;
}

/**
 * Places of the chosen kinds near a point. Tries the Overpass servers (all at once, up to 8 s),
 * then falls back to Nominatim. Results are saved in the browser for a day.
 */
export async function findPlaces(
  center: Coordinates,
  radiusMeters: number,
  kinds: PlaceKind[],
  signal?: AbortSignal
): Promise<Place[]> {
  const cacheKey = `places2:${kinds.join(',')}:${center.lat.toFixed(3)},${center.lon.toFixed(3)}:${Math.round(radiusMeters)}`;
  const cached = readCache<Place[]>(cacheKey, DAY);
  if (cached) return cached;

  let found: Place[];
  try {
    const data = await fetchFastest<OverpassResponse>(
      OVERPASS_SERVERS, 'The restaurant search',
      { method: 'POST', body: new URLSearchParams({ data: buildQuery(center, radiusMeters, kinds) }) },
      signal, OVERPASS_TIMEOUT_MS);
    found = data.elements.map(toPlace).filter((p): p is Place => p !== null);
  } catch (err) {
    if (signal?.aborted) throw err;
    try {
      found = await searchNominatim(center, radiusMeters, kinds, signal); // Overpass is down: use the backup
    } catch (backupErr) {
      if (signal?.aborted) throw backupErr;
      throw new ApiError('The place search is down on every server right now. Try again in a minute, or load the saved example.');
    }
  }

  // Chains often appear twice (a node and a building); keep one per name + rough location.
  const seen = new Set<string>();
  const places = found.filter(place => {
    const key = `${place.name.toLowerCase()}@${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  writeCache(cacheKey, places);
  return places;
}
