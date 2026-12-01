/** A fetch error with a message that's safe to show to users. */
export class ApiError extends Error {}

/**
 * Typed fetch helper: fetches a URL and returns the JSON as type T.
 * Throws ApiError with a readable message on network errors and bad status codes.
 */
export async function fetchJson<T>(
  url: string,
  service: string,
  init: RequestInit = {}
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (err) {
    // Aborts are expected (user started a new search); let the caller ignore them.
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(`Couldn't reach ${service}. Check your connection and try again.`);
  }

  if (response.status === 429) {
    throw new ApiError(`${service} says we're sending too many requests. Wait a minute and try again.`);
  }
  if (!response.ok) {
    throw new ApiError(`${service} returned an error (${response.status}). Try again in a moment.`);
  }
  return (await response.json()) as T;
}

/** Waits ms milliseconds, but stops early (with an AbortError) if the search is cancelled. */
export function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });
}

const SERVER_TIMEOUT_MS = 15_000;

/**
 * Free public APIs often run on several volunteer servers with the same data.
 * Tries each URL in order (giving each up to 15 s) and returns the first good answer.
 * Only if every server fails does the user see an error.
 */
export async function fetchFromAny<T>(
  urls: string[],
  service: string,
  init: RequestInit = {},
  signal?: AbortSignal
): Promise<T> {
  let lastError: unknown;
  for (const url of urls) {
    // Stop waiting after 15 s, but still stop at once if the user starts a new search.
    const timeout = AbortSignal.timeout(SERVER_TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      return await fetchJson<T>(url, service, { ...init, signal: combined });
    } catch (err) {
      if (signal?.aborted) throw err; // the user cancelled: don't try other servers
      lastError = err;               // overloaded or too slow: try the next server
    }
  }
  if (lastError instanceof ApiError) {
    throw new ApiError(`${service} is busy on every server right now. Try again in a minute, or load the saved example.`);
  }
  throw lastError;
}

/**
 * Sends the same request to every server AT ONCE and uses whichever answers first;
 * the others are cancelled. Used for the restaurant search, where one server can take
 * 2 seconds and another 15 for the exact same query.
 */
export async function fetchFastest<T>(
  urls: string[],
  service: string,
  init: RequestInit = {},
  signal?: AbortSignal,
  timeoutMs = SERVER_TIMEOUT_MS
): Promise<T> {
  const controllers = urls.map(() => new AbortController());
  const stopAll = () => controllers.forEach(c => c.abort());
  signal?.addEventListener('abort', stopAll, { once: true });

  try {
    return await Promise.any(urls.map((url, i) => {
      const own = AbortSignal.any([controllers[i].signal, AbortSignal.timeout(timeoutMs)]);
      return fetchJson<T>(url, service, { ...init, signal: own });
    }));
  } catch {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw new ApiError(`${service} is busy on every server right now. Try again in a minute, or load the saved example.`);
  } finally {
    stopAll(); // cancel the slower requests
    signal?.removeEventListener('abort', stopAll);
  }
}
