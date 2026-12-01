import type { Place, RankedPlace } from '../types';

/**
 * The core idea of HalfWay.
 *
 * "Closest to the middle" isn't fair: a spot can be near the geographic middle but sit
 * across a highway from one person. So we score every place by REAL travel time:
 *
 *   1. maxTime   – the longest trip anyone has to make. Lower is fairer. (primary)
 *   2. totalTime – everyone's trips added up. Lower wastes less time overall. (tie-breaker)
 *
 * Minimizing the worst trip is called a "minimax" rule: nobody gets stuck with a long drive
 * just so everyone else's is short.
 *
 * times[personIndex][placeIndex] comes straight from the OSRM table (seconds, or null).
 */
export function rankPlaces(places: Place[], times: (number | null)[][]): RankedPlace[] {
  const ranked: RankedPlace[] = [];

  places.forEach((place, placeIndex) => {
    const trips = times.map(row => row[placeIndex]);
    // Skip any place someone can't reach by road.
    if (trips.some(t => t === null || t === undefined)) return;
    const secs = trips as number[];

    ranked.push({
      place,
      times: secs,
      maxTime: Math.max(...secs),
      totalTime: secs.reduce((a, b) => a + b, 0),
      spread: Math.max(...secs) - Math.min(...secs),
    });
  });

  // Compare the longest trip in whole minutes, so a place that's a few seconds "fairer"
  // doesn't beat one that saves everyone several minutes; equal minutes -> less total driving wins.
  // (Rounding first keeps the order consistent no matter what order the places came in.)
  const minutes = (s: number) => Math.round(s / 60);
  return ranked.sort((a, b) =>
    minutes(a.maxTime) - minutes(b.maxTime) || a.totalTime - b.totalTime);
}

/** 754 -> "13 min", 4000 -> "1 h 7 min" */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
