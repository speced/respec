"use strict";

import { flushIframes, makeRSDoc, makeStandardOps } from "../SpecHelper.js";

describe("Core — Location Hash", () => {
  afterAll(flushIframes);
  const ops = makeStandardOps();
  const simpleURL = "/tests/spec/core/simple.html";
  const legacyIndexedURL = "/tests/spec/core/location-hash-legacy-indexed.html";

  describe("legacy fragment format", () => {
    it("leaves editor defined id alone, even if they include illegal chars", async () => {
      const expectedHash = "#custom_id(¡™£¢∞§¶•ªº)";
      const testURL = `${simpleURL}${expectedHash}`;
      const doc = await makeRSDoc(ops, testURL);
      expect(decodeURIComponent(doc.location.hash)).toBe(expectedHash);
    }, 20000);
    it("recovers from legacy IDL methods frags", async () => {
      const testURL = `${simpleURL}#dom-test-foo()`;
      const doc = await makeRSDoc(ops, testURL);
      expect(doc.location.hash).toBe("#dom-test-foo");
    }, 20000);
    it("recovers legacy encoded hashes for slots", async () => {
      const testURL = `${simpleURL}#dfn-%5B%5Bescapedslot%5D%5D`;
      const doc = await makeRSDoc(ops, testURL);
      expect(doc.location.hash).toBe("#dfn-escapedslot");
    }, 20000);
    for (const [legacyHash, expected] of [
      ["#dfn-unsafe-current-time", "#dfn-window-unsafe-current-time"],
      ["#dfn-unsafe-current-time-0", "#dfn-worker-unsafe-current-time"],
      ["#dfn-unsafe-current-time-1", "#dfn-global-unsafe-current-time"],
      // "ready state" also ends in "state" but is a different term.
      ["#dfn-state", "#dfn-request-state"],
      ["#dfn-state-0", "#dfn-response-state"],
    ]) {
      it(`recovers legacy dfn hash ${legacyHash}`, async () => {
        const doc = await makeRSDoc(ops, `${legacyIndexedURL}${legacyHash}`);
        expect(doc.location.hash).toBe(expected);
      }, 20000);
    }
  });
});
