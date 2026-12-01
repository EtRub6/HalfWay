import type { AddressSuggestion, Coordinates, LocatedPerson, NominatimResult, Person, PhotonResponse, PostalAddress } from '../types';
import { ApiError, fetchJson, wait } from './http';
import { readCache, writeCache } from '../lib/cache';

// Turning an address into coordinates ("geocoding"). Both services use OpenStreetMap data
// and need no API key.
//  - Photon (by Komoot): fast, allows several requests at once, so everyone is looked up in parallel.
//  - Nominatim: the backup. Its rule is 1 request per second, so it goes one person at a time.
const PHOTON = 'https://photon.komoot.io/api/';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const US_BBOX = '-125,24,-66,50'; // keep matches inside the continental US

type Match = { lat: number; lon: number; matchedAddress: string };
const WEEK = 7 * 24 * 60 * 60 * 1000;

async function photonLookup(address: string, signal?: AbortSignal): Promise<Match | null> {
  const params = new URLSearchParams({ q: address, limit: '1', bbox: US_BBOX, lang: 'en' });
  const data = await fetchJson<PhotonResponse>(`${PHOTON}?${params}`, 'The address lookup', { signal });
  const hit = data.features[0];
  if (!hit) return null;
  const p = hit.properties;
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const parts = [p.name !== p.city ? p.name : undefined, street, p.city, p.state, p.postcode];
  const [lon, lat] = hit.geometry.coordinates;
  return { lat, lon, matchedAddress: [...new Set(parts.filter(Boolean))].join(', ') };
}

async function nominatimLookup(address: string, signal?: AbortSignal): Promise<Match | null> {
  const params = new URLSearchParams({ q: address, format: 'jsonv2', limit: '1', countrycodes: 'us' });
  const results = await fetchJson<NominatimResult[]>(`${NOMINATIM}?${params}`, 'The address lookup', { signal });
  if (results.length === 0) return null;
  return { lat: Number(results[0].lat), lon: Number(results[0].lon), matchedAddress: results[0].display_name };
}

function notFound(person: Person): ApiError {
  const who = person.name.trim() || 'one person';
  return new ApiError(`We couldn't find "${person.address}" (${who}). Try adding a city and state, like "Edison, NJ".`);
}

/** Turns one Photon result into a two-line suggestion for the address box. */
function toSuggestion(f: PhotonResponse['features'][number]): AddressSuggestion {
  const p = f.properties;
  const street = [p.housenumber, p.street && titleCase(p.street)].filter(Boolean).join(' ');
  const title = (p.name ? titleCase(p.name) : '') || street || p.city || 'Unnamed place';
  const place = [p.city, [p.state, p.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const detail = [p.name && street ? street : undefined, place].filter(Boolean).join(', ');
  const [lon, lat] = f.geometry.coordinates;
  return { lat, lon, title, detail };
}

/** Some OpenStreetMap streets are stored in capitals ("FRELINGHUYSEN ROAD"); tidy those up. */
function titleCase(text: string): string {
  // Only fix text that is ALL capitals and long (so "IHOP" stays "IHOP").
  if (text !== text.toUpperCase() || text.length <= 5) return text;
  return text.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

const NJ_CENTER = { lat: 40.5, lon: -74.45 }; // rank nearby matches first

/** Address suggestions while typing (Photon is built for this: fast, and works on half-typed text). */
export async function suggestAddresses(text: string, signal?: AbortSignal): Promise<AddressSuggestion[]> {
  const params = new URLSearchParams({
    q: text, limit: '6', bbox: US_BBOX, lang: 'en',
    lat: String(NJ_CENTER.lat), lon: String(NJ_CENTER.lon),
  });
  const data = await fetchJson<PhotonResponse>(`${PHOTON}?${params}`, 'Address suggestions', { signal });
  // The same building can come back twice; keep one per title + detail.
  const seen = new Set<string>();
  return data.features.map(toSuggestion).filter(s => {
    const key = `${s.title}|${s.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 5);
}

/** Looks up everyone's address: cached ones instantly, the rest in parallel, with a backup service. */
export async function geocodeAll(people: Person[], signal?: AbortSignal): Promise<LocatedPerson[]> {
  const key = (p: Person) => `geo:${p.address.trim().toLowerCase()}`;

  // 1. Photon, everyone at once. A failed request becomes undefined so we can retry it below.
  const first = await Promise.all(people.map(async person => {
    // Picked from the suggestions: we already know the exact point.
    if (person.pinned) {
      const { lat, lon, title, detail } = person.pinned;
      return { lat, lon, matchedAddress: [title, detail].filter(Boolean).join(', ') };
    }
    const cached = readCache<Match>(key(person), WEEK);
    if (cached) return cached;
    try {
      return await photonLookup(person.address, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      return undefined; // Photon down or slow: try Nominatim
    }
  }));

  // 2. Anyone Photon couldn't handle goes to Nominatim, one per second.
  const located: LocatedPerson[] = [];
  let usedNominatim = false;
  for (const [i, person] of people.entries()) {
    let match = first[i];
    if (match === undefined || match === null) {
      if (usedNominatim) await wait(1100, signal);
      usedNominatim = true;
      match = await nominatimLookup(person.address, signal);
    }
    if (!match) throw notFound(person);
    if (!person.pinned) writeCache(key(person), match);
    located.push({ ...person, ...match });
  }
  return located;
}

/**
 * Reverse lookup: the postal address at a point. Many places in OpenStreetMap have no
 * address saved, so we ask Photon what's there (it usually recognizes the place itself).
 * Saved for a month, since a restaurant's address doesn't change.
 */
export async function addressAt(point: Coordinates, signal?: AbortSignal): Promise<PostalAddress | null> {
  const key = `addr:${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
  const cached = readCache<PostalAddress>(key, 30 * 24 * 60 * 60 * 1000);
  if (cached) return cached;

  const params = new URLSearchParams({ lat: String(point.lat), lon: String(point.lon), limit: '1', lang: 'en' });
  const data = await fetchJson<PhotonResponse>(`https://photon.komoot.io/reverse?${params}`, 'The address lookup', { signal });
  const p = data.features[0]?.properties;
  if (!p) return null;
  const address: PostalAddress = {
    street: [p.housenumber, p.street && titleCase(p.street)].filter(Boolean).join(' ') || undefined,
    city: p.city,
    state: p.state,
    postcode: p.postcode,
  };
  writeCache(key, address);
  return address;
}
