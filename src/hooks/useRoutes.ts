import { useEffect, useRef, useState } from 'react';
import type { Coordinates, LocatedPerson, Place } from '../types';
import { getRoute } from '../api/travelTimes';
import { wait } from '../api/http';

/** personId -> the points along their drive to the selected place */
export type RouteMap = Record<string, Coordinates[]>;

/**
 * Loads each person's real driving route to the selected place, for drawing on the map.
 * - One request per person, 1.1 s apart (the OSRM demo server allows 1 request per second).
 * - Routes are cached, so clicking back to a place you already looked at is instant.
 * - Picking a different place cancels routes still loading for the old one.
 * If a route can't be loaded, the map just draws a straight line for that person.
 */
export function useRoutes(people: LocatedPerson[], place: Place | undefined): RouteMap {
  const cache = useRef(new Map<string, Coordinates[]>());
  const [routes, setRoutes] = useState<RouteMap>({});

  useEffect(() => {
    if (!place) { setRoutes({}); return; }
    const target = place;
    const controller = new AbortController();
    const key = (personId: string) => `${personId}->${target.id}`;

    // Show whatever is already cached right away.
    const fromCache = (): RouteMap => Object.fromEntries(
      people.flatMap(p => {
        const r = cache.current.get(key(p.id));
        return r ? [[p.id, r]] : [];
      })
    );
    setRoutes(fromCache());

    async function load() {
      for (const person of people) {
        if (cache.current.has(key(person.id))) continue;
        try {
          // Wait before every request, including the first: the travel-time request
          // may have just gone out, and this also keeps quick clicking from flooding the server.
          await wait(1100, controller.signal);
          const route = await getRoute(person, target, controller.signal);
          cache.current.set(key(person.id), route);
          setRoutes(fromCache());
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          // Leave this person without a route; the map falls back to a straight line.
        }
      }
    }

    load();
    return () => controller.abort();
  }, [people, place]);

  return routes;
}
