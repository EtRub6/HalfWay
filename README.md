# HalfWay

**Meet in the fair middle.** HalfWay finds the fairest place for a group to meet, based on everyone's real driving time instead of straight-line distance.

Rutgers Blueprint — Frontend SWE Fellowship, Fall 2026 final project. Built with React, TypeScript, and Vite.

**Team:** Ethan Rubinstein, Dennis, Aprant, and Kevin.

**Live site:** https://etrub6.github.io/HalfWay/

## Run it

Node.js 22.12+.

```bash
npm install
npm run dev
```

Open the link Vite prints (it ends in `/HalfWay/`).

## How it works

1. **Find everyone** — every address is sent to **Photon** (an OpenStreetMap geocoder) at the same time and comes back as latitude/longitude. If Photon fails, **Nominatim** is the backup (one request per second, its usage rule).
2. **Find places in the middle** — we average everyone's coordinates to get a search center, then ask the **Overpass API** for named restaurants/cafés/etc. around it. The same query goes to three Overpass servers at once and we use whichever answers first, because their speed varies a lot (2 s vs. 15 s). If none answers within 8 s, **Nominatim** is used as a backup place search. The radius grows with how spread out the group is, and doubles (up to twice) if fewer than 8 places come back. We keep the 30 closest to the center.
   With **Open now only** on, places whose OpenStreetMap opening hours say they're closed are skipped (`src/lib/openingHours.ts` reads formats like `Mo-Fr 11:00-22:00`). Places with no saved hours are kept and labeled "Hours unknown".
3. **Time every trip** — one **OSRM** "table" request returns the driving time from every person to every candidate place (a people × places matrix).
4. **Rank by fairness** (`src/lib/fairness.ts`) — each place is scored by its **longest single trip** in whole minutes (lower = fairer), with **total time** as the tie-breaker. This "minimax" rule means nobody gets stuck with a long drive so everyone else's is short.

Example from real data (Edison / Piscataway / New Brunswick): *Cuzin's Seafood Clam Bar* has the lowest combined time (16 min), but Piscataway's trip would be 9 min, so *Paparazzi Cafe* wins: nobody drives more than 8 min.

Addresses and place searches are saved in the browser for a day (`src/lib/cache.ts`), so repeating a search is instant.

All the APIs are free, open-source, and need no API key, which matters because a GitHub Pages site can't hide keys.

## Project requirements → where they are

| Requirement | Where |
| --- | --- |
| Open-source API, fetch + display | `src/api/` (Nominatim, Overpass, OSRM) |
| `useState` / `useEffect` | `src/hooks/useMeetup.ts` (search runs in a `useEffect`, aborts stale searches), `App.tsx`, `Results.tsx` |
| TypeScript types for API data and props | `src/types.ts`, every component's `Props` |
| Loading and error states | `StatusSteps.tsx` (step-by-step progress), error panel in `App.tsx`, friendly messages in `api/http.ts` |
| Optional: responsive design | `src/styles.css` media queries |
| Optional: reusable typed hook/fetch | `fetchJson<T>()` in `api/http.ts`, `useMeetup()`, `useTheme()` |

## Files

| File | What it does |
| --- | --- |
| `src/App.tsx` | Layout (full-screen map + side panel); holds form state and the selected place |
| `src/hooks/useMeetup.ts` | Runs the 4-step pipeline and tracks status, result, error |
| `src/hooks/useHiddenPlaces.ts` | Places the user hid as closed (OpenStreetMap can be out of date), saved in the browser |
| `src/hooks/useRoutes.ts` | Loads each person's real road route to the selected place, for the map |
| `src/api/geocode.ts` | Address → coordinates (Photon, Nominatim as backup) |
| `src/api/places.ts` | Places near a point (Overpass, several servers raced) |
| `src/api/travelTimes.ts` | Drive-time matrix and route lines (OSRM, with a backup server) |
| `src/api/http.ts` | Typed fetch helpers: `fetchJson`, `fetchFromAny` (fallback), `fetchFastest` (race) |
| `src/lib/fairness.ts` | Ranking rule + time formatting |
| `src/lib/geo.ts`, `src/lib/cache.ts` | Center/distance math; caching results in the browser |
| `src/lib/openingHours.ts` | Reads opening hours and says if a place is open now |
| `src/components/AddressInput.tsx` | Address box with suggestions as you type |
| `src/components/MapView.tsx` | Full-screen map (MapLibre + OpenFreeMap styles) with our own layer on top: shields, routes, and the spot sign |
| `src/components/PeopleForm.tsx` | People + place-type inputs, validation |
| `src/components/TripSummary.tsx` | The folded-up form after a search |
| `src/components/SelectedPlace.tsx` | The selected place and everyone's drive time |
| `src/components/PlaceList.tsx` | All options, fairest first |
| `src/components/StatusSteps.tsx` | Loading progress |
| `src/components/Shield.tsx` | Route-shield marker used for each person |
| `public/demo-result.json` | A real saved result, used by "Load a saved example" |

## Demo tip

The free servers have no uptime guarantee. If a live search fails during the presentation, click **Load the saved example instead**: it loads a real result captured from the same APIs.

## Deploy to GitHub Pages

The repo is `EtRub6/HalfWay`: push, run `npm run deploy`, then set **Settings → Pages → Source** to the `gh-pages` branch. The live site is https://etrub6.github.io/HalfWay/ (if the repo is renamed, change `base` in `vite.config.ts`).

## Credits

Map data © OpenStreetMap contributors; map styles by OpenFreeMap (OpenMapTiles), drawn with MapLibre. Geocoding by Nominatim, places by Overpass API, routing by OSRM.
