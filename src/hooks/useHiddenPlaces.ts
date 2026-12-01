import { useState } from 'react';

const KEY = 'halfway:hidden-places';

function load(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Places the user marked as closed. OpenStreetMap is edited by volunteers and can be behind
 * (a restaurant that shut down last month may still be listed), so the user can hide a place.
 * The list is saved in the browser, so a hidden place stays hidden in later searches.
 */
export function useHiddenPlaces() {
  const [hidden, setHidden] = useState<Set<string>>(load);

  const save = (next: Set<string>) => {
    setHidden(next);
    try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch { /* storage blocked */ }
  };

  return {
    hidden,
    hide: (id: string) => save(new Set(hidden).add(id)),
    showAll: () => save(new Set()),
  };
}
