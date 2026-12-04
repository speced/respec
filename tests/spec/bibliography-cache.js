// Answers repeat bibliography requests from memory, as the HTTP cache does in
// Chrome and Firefox. Safari driven by safaridriver does not reuse its HTTP
// cache, so without this every document that cites a specification pays a
// network round trip to the bibliography service.

const BIBLIOGRAPHY_URL =
  /^https:\/\/(?:api\.specref\.org|respec\.org)\/bibrefs\?/;

// A request that asks for anything other than the plain answer must reach the
// network: another cache mode, a range, a conditional request, or a mode whose
// response a shared copy could not stand in for.
const REQUEST_HEADERS_THAT_BYPASS = [
  "range",
  "if-none-match",
  "if-modified-since",
];

/**
 * @param {Request} request
 * @returns {boolean} true when `request` is a plain read of a bibliography
 */
export function isCacheable(request) {
  return (
    request.method === "GET" &&
    BIBLIOGRAPHY_URL.test(request.url) &&
    request.mode === "cors" &&
    request.cache === "default" &&
    request.redirect === "follow" &&
    !REQUEST_HEADERS_THAT_BYPASS.some(name => request.headers.has(name))
  );
}

/**
 * @param {Headers} headers
 * @returns {number} how many milliseconds the response may be reused, 0 for never
 */
function freshnessOf(headers) {
  const cacheControl = (headers.get("Cache-Control") ?? "").toLowerCase();
  if (/\b(?:no-store|no-cache|private)\b/.test(cacheControl)) return 0;
  // A directive starts the header or follows a comma, so `x-max-age=5` is not
  // `max-age`. A value that is not plain digits counts as no max-age.
  const maxAge = /(?:^|,)\s*max-age="?(\d+)"?\s*(?:,|$)/.exec(cacheControl);
  return maxAge ? Number(maxAge[1]) * 1000 : 0;
}

// A body may not accompany these statuses, even an empty one.
const NULL_BODY_STATUSES = [101, 204, 205, 304];

/** @param {{ body: ArrayBuffer, init: ResponseInit }} entry */
function copyOf({ body, init }) {
  const noBody = NULL_BODY_STATUSES.includes(
    /** @type {number} */ (init.status)
  );
  return new Response(noBody ? null : body, init);
}

/**
 * @param {object} [options]
 * @param {(url: string) => Promise<Response>} [options.fetchFn]
 * @param {() => number} [options.now]
 */
export function createBibliographyCache({
  fetchFn = url => fetch(url),
  now = Date.now,
} = {}) {
  /** @type {Map<string, Promise<{ body: ArrayBuffer, init: ResponseInit, expiresAt: number }>>} */
  const entries = new Map();

  /**
   * Loads one URL without the caller's request, so one caller giving up does
   * not fail the others that share the answer.
   * @param {string} url
   */
  async function load(url) {
    const response = await fetchFn(url);
    const body = await response.arrayBuffer();
    const init = {
      status: response.status,
      statusText: response.statusText,
      headers: [...response.headers],
    };
    const reusable = response.status === 200;
    const expiresAt = reusable ? now() + freshnessOf(response.headers) : 0;
    return { body, init, expiresAt };
  }

  return {
    /**
     * @param {Request} request a request that passed isCacheable
     * @returns {Promise<Response>}
     */
    async respond(request) {
      const { url } = request;
      const pending = entries.get(url);
      const entry = pending && (await pending.catch(() => null));
      if (entry && entry.expiresAt > now()) return copyOf(entry);
      // A miss, a failure, an answer that must not be reused, or a stale one:
      // ask the network. Callers that arrive while that request is in flight
      // find it in the map and share it.
      const latest = entries.get(url);
      const next = latest && latest !== pending ? latest : load(url);
      entries.set(url, next);
      return copyOf(await next);
    },
    clear() {
      entries.clear();
    },
  };
}
