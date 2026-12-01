import { useCallback, useEffect, useState } from 'react';
import type { MeetupResult, MeetupStatus, Person, PlaceKind } from '../types';
import { geocodeAll } from '../api/geocode';
import { findPlaces } from '../api/places';
import { getTravelTimes } from '../api/travelTimes';
import { fetchJson } from '../api/http';
import { centerOf, distanceMeters, spreadRadius } from '../lib/geo';
import { rankPlaces } from '../lib/fairness';
import { openStatus } from '../lib/openingHours';
import type { Place } from '../types';

export interface SearchRequest {
  people: Person[];
  kinds: PlaceKind[];
  /** Skip places whose saved opening hours say they're closed right now. */
  openNow?: boolean;
  /** Load the saved example instead of calling the APIs (backup for live demos). */
  demo?: boolean;
}

export interface MeetupState {
  status: MeetupStatus;
  result: MeetupResult | null;
  error: string | null;
  search: (request: SearchRequest) => void;
  reset: () => void;
}

const MAX_CANDIDATES = 30; // keeps the OSRM table request small and fast
const MIN_CANDIDATES = 8;  // fewer than this and we widen the search area

/**
 * Runs the whole HalfWay pipeline:
 *   addresses -> coordinates (Nominatim) -> nearby places (Overpass)
 *   -> travel times (OSRM) -> fairness ranking.
 *
 * Calling search() stores a request in state; the useEffect below reacts to it.
 * Starting a new search aborts the old one, so stale results never overwrite new ones.
 */
export function useMeetup(): MeetupState {
  const [request, setRequest] = useState<SearchRequest | null>(null);
  const [status, setStatus] = useState<MeetupStatus>('idle');
  const [result, setResult] = useState<MeetupResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function run(req: SearchRequest) {
      setError(null);
      setResult(null);
      try {
        if (req.demo) {
          setStatus('routing');
          const saved = await fetchJson<MeetupResult>(
            `${import.meta.env.BASE_URL}demo-result.json`, 'The demo data', { signal });
          setResult(saved);
          setStatus('done');
          return;
        }

        // 1. Where is everyone?
        setStatus('locating');
        const people = await geocodeAll(req.people, signal);

        // 2. What's near the middle? Start with a radius based on how spread out the group is.
        setStatus('searching');
        const center = centerOf(people);
        let radius = Math.min(Math.max(spreadRadius(center, people) * 0.35, 1500), 6000);
        // Places with no saved hours are kept: "unknown" isn't the same as "closed".
        const usable = (found: Place[]) =>
          req.openNow ? found.filter(p => openStatus(p.openingHours)?.open !== false) : found;
        let places = usable(await findPlaces(center, radius, req.kinds, signal));
        for (let tries = 0; places.length < MIN_CANDIDATES && tries < 2; tries++) {
          radius *= 2;
          places = usable(await findPlaces(center, radius, req.kinds, signal));
        }
        if (places.length === 0) {
          throw new Error(req.openNow
            ? 'Nothing near the middle of your group is open right now. Turn off "Open now only" or add more place types.'
            : 'No matching places near the middle of your group. Try including more place types.');
        }
        // Keep the ones closest to the middle so the routing request stays small.
        const candidates = [...places]
          .sort((a, b) => distanceMeters(center, a) - distanceMeters(center, b))
          .slice(0, MAX_CANDIDATES);

        // 3. How long does everyone take to get to each place?
        setStatus('routing');
        const times = await getTravelTimes(people, candidates, signal);

        // 4. Rank by fairness.
        const ranked = rankPlaces(candidates, times);
        if (ranked.length === 0) throw new Error("We couldn't find a driving route to any of the places found.");

        // Keep 20: the extras fill in if the user hides places that have closed.
        setResult({ people, center, ranked: ranked.slice(0, 20), candidateCount: candidates.length, searchRadius: radius });
        setStatus('done');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Something went wrong.');
        setStatus('error');
      }
    }

    run(request);
    return () => controller.abort();
  }, [request]);

  const search = useCallback((req: SearchRequest) => setRequest({ ...req }), []);
  const reset = useCallback(() => {
    setRequest(null);
    setStatus('idle');
    setResult(null);
    setError(null);
  }, []);

  return { status, result, error, search, reset };
}
