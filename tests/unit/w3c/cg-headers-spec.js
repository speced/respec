"use strict";

import { snapshotsIndex } from "/src/w3c/templates/cg-headers.js";

const INCUBATION = "https://incubation.w3.org/";

describe("W3C - CG headers - snapshotsIndex", () => {
  it("builds the address from the short name", () => {
    expect(
      snapshotsIndex({ group: "wicg", shortName: "scheduling-apis" })
    ).toBe(`${INCUBATION}specs/scheduling-apis/snapshots/`);
  });

  it("keeps the level, as the metadata lookup key does", () => {
    expect(snapshotsIndex({ group: "wicg", shortName: "foo-2" })).toBe(
      `${INCUBATION}specs/foo-2/snapshots/`
    );
  });

  it("gives a joint publication the same address as any other", () => {
    // The index is per specification, so the group plays no part in it.
    expect(
      snapshotsIndex({ group: ["wicg", "webapps"], shortName: "foo" })
    ).toBe(`${INCUBATION}specs/foo/snapshots/`);
    expect(snapshotsIndex({ shortName: "foo" })).toBe(
      `${INCUBATION}specs/foo/snapshots/`
    );
  });

  it("gives no address without a short name", () => {
    expect(snapshotsIndex({ group: "wicg" })).toBeNull();
    expect(snapshotsIndex({})).toBeNull();
  });

  it("escapes values that would otherwise change the URL's shape", () => {
    expect(snapshotsIndex({ shortName: "c#d" })).toBe(
      `${INCUBATION}specs/c%23d/snapshots/`
    );
  });
});
