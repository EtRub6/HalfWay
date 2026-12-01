import type { Place, PostalAddress } from '../types';

const KIND_LABEL = { restaurant: 'Restaurant', cafe: 'Café', fast_food: 'Fast food', bar: 'Bar' } as const;

/** "Restaurant, pizza" — skipping the cuisine when it just repeats the kind (a café whose cuisine is "cafe"). */
export function placeKind(place: Place): string {
  const kind = KIND_LABEL[place.kind] ?? 'Place';
  const cuisine = place.cuisine && place.cuisine.toLowerCase() !== kind.toLowerCase().replace('é', 'e')
    ? place.cuisine : undefined;
  return [kind, cuisine].filter(Boolean).join(', ');
}

/** "71 Hamilton Street, New Brunswick, New Jersey 08901" from whatever parts we have. */
export function formatAddress(place: Place, found?: PostalAddress | null): string {
  // OpenStreetMap's own tags win; the reverse lookup fills in whatever is missing.
  const [osmStreet, osmCity] = (place.address ?? '').split(', ');
  const street = osmStreet || found?.street;
  const city = osmCity || found?.city;
  const stateZip = [found?.state, place.postcode ?? found?.postcode].filter(Boolean).join(' ');
  return [street, city, stateZip].filter(Boolean).join(', ');
}

/**
 * A Google Maps link that opens THIS place's page, not a list of every branch.
 * Searching the name plus its full address ("IHOP, 3077 Lincoln Highway, Franklin Park,
 * New Jersey 08823") makes Google land on the business itself. If we know no address at all,
 * we fall back to the exact coordinates, which at least drops a pin on the right spot.
 */
export function googleMapsUrl(place: Place, found?: PostalAddress | null): string {
  const address = formatAddress(place, found);
  const query = address ? `${place.name}, ${address}` : `${place.lat},${place.lon}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
