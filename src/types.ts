// ---------- Our app's own data ----------

/** One person in the group, as typed into the form. */
export interface Person {
  id: string;
  name: string;
  address: string;
  /** Set when the address was picked from the suggestions: the exact point, no lookup needed. */
  pinned?: AddressSuggestion;
}

/** One suggestion from the address autocomplete. */
export interface AddressSuggestion extends Coordinates {
  /** Main line, like "110 Frelinghuysen Road" or "Hill Center". */
  title: string;
  /** Second line, like "Piscataway, New Jersey 08854". */
  detail: string;
}

export interface Coordinates {
  lat: number;
  lon: number;
}

/** A person after their address has been turned into coordinates. */
export interface LocatedPerson extends Person, Coordinates {
  /** The full address the geocoder matched, so users can spot a wrong match. */
  matchedAddress: string;
}

export type PlaceKind = 'restaurant' | 'cafe' | 'fast_food' | 'bar';

/** A candidate meeting spot found near the group's middle point. */
export interface Place extends Coordinates {
  id: string;
  name: string;
  kind: PlaceKind;
  cuisine?: string;
  /** Street and town, like "3077 Lincoln Highway, Franklin Park" (when OpenStreetMap has it). */
  address?: string;
  /** ZIP code, used to make the Google Maps link find the exact place. */
  postcode?: string;
  /** OpenStreetMap opening_hours text, like "Mo-Fr 11:00-22:00" (when it's known). */
  openingHours?: string;
}

/** A place plus everyone's travel time to it, and the numbers we rank by. */
export interface RankedPlace {
  place: Place;
  /** Seconds, in the same order as the people array. */
  times: number[];
  /** Longest single trip. This is what "fair" minimizes. */
  maxTime: number;
  /** Everyone's trips added together. Used to break ties. */
  totalTime: number;
  /** Longest trip minus shortest trip. Smaller = more even. */
  spread: number;
}

export interface MeetupResult {
  people: LocatedPerson[];
  center: Coordinates;
  ranked: RankedPlace[];
  /** How many places we found before ranking. */
  candidateCount: number;
  searchRadius: number;
}

export type MeetupStatus = 'idle' | 'locating' | 'searching' | 'routing' | 'done' | 'error';

// ---------- Shapes of the API responses (only the fields we use) ----------

/** Nominatim /search?format=jsonv2 returns an array of these. Coordinates are strings. */
export interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
}

/** A postal address found from a point on the map ("reverse lookup"). */
export interface PostalAddress {
  street?: string;   // "71 Hamilton Street"
  city?: string;
  state?: string;
  postcode?: string;
}

/** Photon /api response (GeoJSON). coordinates are [lon, lat]. */
export interface PhotonResponse {
  features: {
    geometry: { coordinates: [number, number] };
    properties: {
      name?: string;
      housenumber?: string;
      street?: string;
      city?: string;
      county?: string;
      state?: string;
      postcode?: string;
      countrycode?: string;
    };
  }[];
}

/** Nominatim search result with extratags=1 & addressdetails=1 (used as a backup place search). */
export interface NominatimPlace {
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  name: string;
  type: string;
  extratags?: Record<string, string> | null;
  address?: { house_number?: string; road?: string; city?: string; town?: string; village?: string; postcode?: string };
}

/** Overpass API "out center" elements. Nodes have lat/lon; ways have a center. */
export interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface OverpassResponse {
  elements: OverpassElement[];
}

/** OSRM /table response. durations[source][destination] in seconds, null if unreachable. */
export interface OsrmTableResponse {
  code: string;
  message?: string;
  durations?: (number | null)[][];
}

/** OSRM /route response. geometry is GeoJSON: coordinates are [lon, lat] pairs along the roads. */
export interface OsrmRouteResponse {
  code: string;
  message?: string;
  routes?: { duration: number; geometry: { type: 'LineString'; coordinates: [number, number][] } }[];
}
