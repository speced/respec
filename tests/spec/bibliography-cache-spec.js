import { createBibliographyCache, isCacheable } from "./bibliography-cache.js";

const SPECREF_URL = "https://api.specref.org/bibrefs?refs=HTML";
const RESPEC_URL = "https://respec.org/bibrefs?refs=HTML";
const OTHER_SPECREF_URL = "https://api.specref.org/bibrefs?refs=CSS";

function toArrayBuffer(text) {
  const encoded = new TextEncoder().encode(text);
  const buffer = new ArrayBuffer(encoded.byteLength);
  new Uint8Array(buffer).set(encoded);
  return buffer;
}

function makeJsonResponse(
  data,
  {
    status = 200,
    statusText = "OK",
    headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  } = {}
) {
  return new Response(toArrayBuffer(JSON.stringify(data)), {
    status,
    statusText,
    headers: new Headers(headers),
  });
}

describe("isCacheable", () => {
  it("returns false for a HEAD request", () => {
    const request = new Request(SPECREF_URL, { method: "HEAD" });
    expect(isCacheable(request)).toBe(false);
  });

  it("returns false for a URL without a query string", () => {
    const request = new Request("https://api.specref.org/bibrefs");
    expect(isCacheable(request)).toBe(false);
  });

  it("returns false for another path on a bibliography host", () => {
    const request = new Request("https://api.specref.org/other?refs=HTML");
    expect(isCacheable(request)).toBe(false);
  });

  it("returns false for another host", () => {
    const request = new Request("https://example.com/bibrefs?refs=HTML");
    expect(isCacheable(request)).toBe(false);
  });

  it('returns false when cache mode is "reload"', () => {
    const request = new Request(SPECREF_URL, { cache: "reload" });
    expect(isCacheable(request)).toBe(false);
  });

  it('returns false when cache mode is "no-store"', () => {
    const request = new Request(SPECREF_URL, { cache: "no-store" });
    expect(isCacheable(request)).toBe(false);
  });

  it('returns false when cache mode is "no-cache"', () => {
    const request = new Request(SPECREF_URL, { cache: "no-cache" });
    expect(isCacheable(request)).toBe(false);
  });

  it('returns false when mode is "no-cors"', () => {
    const request = new Request(SPECREF_URL, { mode: "no-cors" });
    expect(isCacheable(request)).toBe(false);
  });

  it('returns false when redirect is "manual"', () => {
    const request = new Request(SPECREF_URL, { redirect: "manual" });
    expect(isCacheable(request)).toBe(false);
  });

  it("returns false when the request carries a Range header", () => {
    const request = new Request(SPECREF_URL, {
      headers: new Headers({ Range: "bytes=0-15" }),
    });
    expect(isCacheable(request)).toBe(false);
  });

  it("returns false when the request carries an If-None-Match header", () => {
    const request = new Request(SPECREF_URL, {
      headers: new Headers({ "If-None-Match": '"v1"' }),
    });
    expect(isCacheable(request)).toBe(false);
  });

  it("returns false when the request carries an If-Modified-Since header", () => {
    const request = new Request(SPECREF_URL, {
      headers: new Headers({
        "If-Modified-Since": "Wed, 21 Oct 2015 07:28:00 GMT",
      }),
    });
    expect(isCacheable(request)).toBe(false);
  });

  it("returns true for a plain GET request to api.specref.org/bibrefs", () => {
    const request = new Request(SPECREF_URL);
    expect(isCacheable(request)).toBe(true);
  });

  it("returns true for a plain GET request to respec.org/bibrefs", () => {
    const request = new Request(RESPEC_URL);
    expect(isCacheable(request)).toBe(true);
  });
});

describe("createBibliographyCache", () => {
  it("rejects with the fetch error, keeps nothing, and retries on the next call", async () => {
    const networkError = new Error("Network failure");
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        if (calls === 1) {
          throw networkError;
        }
        return makeJsonResponse({ HTML: { title: "HTML Standard" } });
      },
    });

    let caught;
    try {
      await cache.respond(new Request(SPECREF_URL));
    } catch (err) {
      caught = err;
    }

    expect(caught).toBe(networkError);
    expect(calls).toBe(1);

    const recovered = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(2);
    expect(recovered.status).toBe(200);
    expect(await recovered.json()).toEqual({
      HTML: { title: "HTML Standard" },
    });
  });

  it("returns a 500 response without reusing it and calls fetchFn again next time", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { error: "Internal Server Error" },
          {
            status: 500,
            statusText: "Internal Server Error",
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=86400",
            },
          }
        );
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    expect(first.status).toBe(500);
    expect(calls).toBe(1);

    const second = await cache.respond(new Request(SPECREF_URL));
    expect(second.status).toBe(500);
    expect(calls).toBe(2);
  });

  it("returns a 404 response without reusing it and calls fetchFn again next time", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { error: "Not Found" },
          {
            status: 404,
            statusText: "Not Found",
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=86400",
            },
          }
        );
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    expect(first.status).toBe(404);
    expect(calls).toBe(1);

    const second = await cache.respond(new Request(SPECREF_URL));
    expect(second.status).toBe(404);
    expect(calls).toBe(2);
  });

  it("does not reuse a 206 partial response and calls fetchFn again next time", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return new Response(toArrayBuffer('{"HTML":{}}'), {
          status: 206,
          statusText: "Partial Content",
          headers: new Headers({
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=86400",
          }),
        });
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    expect(first.status).toBe(206);
    const body = await first.arrayBuffer();
    expect(body instanceof ArrayBuffer).toBe(true);
    expect(body.byteLength).toBeGreaterThan(0);
    expect(calls).toBe(1);

    const second = await cache.respond(new Request(SPECREF_URL));
    expect(second.status).toBe(206);
    expect(calls).toBe(2);
  });

  it("returns a 204 response without throwing and does not reuse it", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return new Response(null, {
          status: 204,
          statusText: "No Content",
          headers: new Headers({
            "Cache-Control": "public, max-age=86400",
          }),
        });
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    expect(first instanceof Response).toBe(true);
    expect(first.status).toBe(204);
    expect(calls).toBe(1);

    const second = await cache.respond(new Request(SPECREF_URL));
    expect(second instanceof Response).toBe(true);
    expect(second.status).toBe(204);
    expect(calls).toBe(2);
  });

  it("does not reuse a 200 response with Cache-Control: no-store", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { call: calls },
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-store, max-age=86400",
            },
          }
        );
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    const second = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(2);
    expect(await first.json()).toEqual({ call: 1 });
    expect(await second.json()).toEqual({ call: 2 });
  });

  it("does not reuse a 200 response with Cache-Control: no-cache", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { call: calls },
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-cache, max-age=86400",
            },
          }
        );
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    const second = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(2);
    expect(await first.json()).toEqual({ call: 1 });
    expect(await second.json()).toEqual({ call: 2 });
  });

  it("does not reuse a 200 response with Cache-Control: private", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { call: calls },
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "private, max-age=86400",
            },
          }
        );
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    const second = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(2);
    expect(await first.json()).toEqual({ call: 1 });
    expect(await second.json()).toEqual({ call: 2 });
  });

  it("does not reuse a 200 response whose Cache-Control has no max-age", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { call: calls },
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public",
            },
          }
        );
      },
    });

    await cache.respond(new Request(SPECREF_URL));
    await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(2);
  });

  it("does not reuse a 200 response with no Cache-Control header", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { call: calls },
          {
            headers: {
              "Content-Type": "application/json",
            },
          }
        );
      },
    });

    await cache.respond(new Request(SPECREF_URL));
    await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(2);
  });

  const maxAgeCases = [
    ["x-max-age=3600, max-age=0", 2],
    ["max-age=10abc", 2],
    ["max-age=0.5", 2],
    ['max-age="3600"', 1],
    ["public, max-age=3600, immutable", 1],
    ["PUBLIC, MAX-AGE=3600", 1],
  ];
  for (const [cacheControl, expectedCalls] of maxAgeCases) {
    it(`fetches ${expectedCalls} time(s) for two requests under Cache-Control: ${cacheControl}`, async () => {
      let calls = 0;
      const cache = createBibliographyCache({
        now: () => 1_000,
        fetchFn: async () => {
          calls += 1;
          return makeJsonResponse(
            { call: calls },
            {
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": cacheControl,
              },
            }
          );
        },
      });

      await cache.respond(new Request(SPECREF_URL));
      await cache.respond(new Request(SPECREF_URL));
      expect(calls).toBe(expectedCalls);
    });
  }

  it("reuses a 200 response while elapsed time is under max-age and refetches at or after max-age", async () => {
    let currentTime = 10_000;
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => currentTime,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(
          { version: calls },
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=60",
            },
          }
        );
      },
    });

    const initial = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(1);
    expect(await initial.json()).toEqual({ version: 1 });

    currentTime += 59_999;
    const stillFresh = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(1);
    expect(await stillFresh.json()).toEqual({ version: 1 });

    currentTime += 1;
    const atBoundary = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(2);
    expect(await atBoundary.json()).toEqual({ version: 2 });

    currentTime += 60_001;
    const pastBoundary = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(3);
    expect(await pastBoundary.json()).toEqual({ version: 3 });
  });

  it("calls fetchFn with only the URL string and no caller headers or abort signal", async () => {
    const receivedArgs = [];
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async (...args) => {
        receivedArgs.push(args);
        return makeJsonResponse({ HTML: {} });
      },
    });

    const controller = new AbortController();
    const request = new Request(SPECREF_URL, {
      signal: controller.signal,
      headers: new Headers({ "X-Caller-Id": "caller-1" }),
    });

    await cache.respond(request);

    expect(receivedArgs.length).toBe(1);
    expect(receivedArgs[0].length).toBe(1);
    expect(typeof receivedArgs[0][0]).toBe("string");
    expect(receivedArgs[0][0]).toBe(request.url);
  });

  it("calls fetchFn once for concurrent requests started before the first settles and delivers the data to all", async () => {
    let calls = 0;
    let resolveFetch;
    const pendingFetch = new Promise(resolve => {
      resolveFetch = resolve;
    });

    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: () => {
        calls += 1;
        return pendingFetch;
      },
    });

    const p1 = cache.respond(new Request(SPECREF_URL));
    const p2 = cache.respond(new Request(SPECREF_URL));
    const p3 = cache.respond(new Request(SPECREF_URL));

    expect(calls).toBe(1);

    resolveFetch(makeJsonResponse({ HTML: { title: "HTML" } }));

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(calls).toBe(1);
    expect(await r1.json()).toEqual({ HTML: { title: "HTML" } });
    expect(await r2.json()).toEqual({ HTML: { title: "HTML" } });
    expect(await r3.json()).toEqual({ HTML: { title: "HTML" } });
  });

  it("caches a 200 public max-age response and returns an independently readable Response on every call", async () => {
    let calls = 0;
    const payload = {
      HTML: {
        title: "HTML Living Standard",
        href: "https://html.spec.whatwg.org/",
      },
    };
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () => {
        calls += 1;
        return makeJsonResponse(payload);
      },
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(1);
    expect(await first.json()).toEqual(payload);

    const second = await cache.respond(new Request(SPECREF_URL));
    const third = await cache.respond(new Request(SPECREF_URL));
    expect(calls).toBe(1);

    expect(await second.json()).toEqual(payload);
    expect(await third.json()).toEqual(payload);
  });

  it("maintains separate cache entries for different URLs", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async url => {
        calls += 1;
        return makeJsonResponse({ requestedUrl: url });
      },
    });

    const htmlFirst = await cache.respond(new Request(SPECREF_URL));
    const cssFirst = await cache.respond(new Request(OTHER_SPECREF_URL));
    expect(calls).toBe(2);
    expect(await htmlFirst.json()).toEqual({ requestedUrl: SPECREF_URL });
    expect(await cssFirst.json()).toEqual({ requestedUrl: OTHER_SPECREF_URL });

    const htmlSecond = await cache.respond(new Request(SPECREF_URL));
    const cssSecond = await cache.respond(new Request(OTHER_SPECREF_URL));
    expect(calls).toBe(2);
    expect(await htmlSecond.json()).toEqual({ requestedUrl: SPECREF_URL });
    expect(await cssSecond.json()).toEqual({ requestedUrl: OTHER_SPECREF_URL });
  });

  it("removes every cached entry when clear() is called", async () => {
    let calls = 0;
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async url => {
        calls += 1;
        return makeJsonResponse({ url, call: calls });
      },
    });

    await cache.respond(new Request(SPECREF_URL));
    await cache.respond(new Request(OTHER_SPECREF_URL));
    expect(calls).toBe(2);

    await cache.respond(new Request(SPECREF_URL));
    await cache.respond(new Request(OTHER_SPECREF_URL));
    expect(calls).toBe(2);

    cache.clear();

    const htmlAfterClear = await cache.respond(new Request(SPECREF_URL));
    const cssAfterClear = await cache.respond(new Request(OTHER_SPECREF_URL));
    expect(calls).toBe(4);
    expect(await htmlAfterClear.json()).toEqual({ url: SPECREF_URL, call: 3 });
    expect(await cssAfterClear.json()).toEqual({
      url: OTHER_SPECREF_URL,
      call: 4,
    });
  });

  it("preserves status, statusText, and Content-Type on original and cached responses", async () => {
    const contentType = "application/json; charset=utf-8";
    const cache = createBibliographyCache({
      now: () => 1_000,
      fetchFn: async () =>
        makeJsonResponse(
          { HTML: {} },
          {
            status: 200,
            statusText: "OK",
            headers: {
              "Content-Type": contentType,
              "Cache-Control": "public, max-age=86400",
            },
          }
        ),
    });

    const first = await cache.respond(new Request(SPECREF_URL));
    expect(first.status).toBe(200);
    expect(first.statusText).toBe("OK");
    expect(first.headers.get("Content-Type")).toBe(contentType);

    const second = await cache.respond(new Request(SPECREF_URL));
    expect(second.status).toBe(200);
    expect(second.statusText).toBe("OK");
    expect(second.headers.get("Content-Type")).toBe(contentType);
  });
});
