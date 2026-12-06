"use strict";

import {
  flushIframes,
  makeRSDoc,
  makeStandardOps,
  warningFilters,
} from "../../SpecHelper.js";

describe("Core — linter-rules - prefer-xref", () => {
  const name = "core/linter-rules/prefer-xref";
  const lintWarnings = warningFilters.filter(name);

  afterAll(() => {
    flushIframes();
  });

  /**
   * @param {string} html content placed inside a section
   * @param {object} [conf] overrides for the default config
   * @param {string} [sectionAttrs] attributes for the wrapping section
   */
  async function lint(html, conf = {}, sectionAttrs = "") {
    const body = `<section ${sectionAttrs}><h2>Test</h2>${html}</section>`;
    const ops = makeStandardOps(
      { lint: { "prefer-xref": true }, xref: "web-platform", ...conf },
      body
    );
    return lintWarnings(await makeRSDoc(ops));
  }

  it("does not warn when the rule is turned off", async () => {
    const warnings = await lint(
      `<p><a data-cite="HTML#the-a-element">a element</a></p>`,
      { lint: { "prefer-xref": false } }
    );
    expect(warnings).toHaveSize(0);
  });

  it("does not warn when xref is not enabled", async () => {
    const warnings = await lint(
      `<p><a data-cite="HTML#the-a-element">a element</a></p>`,
      { xref: false }
    );
    expect(warnings).toHaveSize(0);
  });

  it("does not warn when xref is enabled with no spec list (xref: true)", async () => {
    // With xref: true the covered specs are unknown without a network call.
    const warnings = await lint(
      `<p><a data-cite="HTML#the-a-element">a element</a></p>`,
      { xref: true }
    );
    expect(warnings).toHaveSize(0);
  });

  it("warns for data-cite with fragment on a spec in the xref profile", async () => {
    const warnings = await lint(
      `<p><a data-cite="HTML#the-a-element">a element</a></p>`
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("HTML");
  });

  it("warns once per spec key, grouping all offending elements together", async () => {
    const warnings = await lint(`
      <p><a data-cite="HTML#the-a-element">a element</a></p>
      <p><a data-cite="HTML#the-p-element">p element</a></p>
      <p><a data-cite="INFRA#list">list</a></p>`);
    expect(warnings).toHaveSize(2);
    const htmlWarning = warnings.find(w => w.message.includes("HTML"));
    const infraWarning = warnings.find(w => w.message.includes("INFRA"));
    expect(htmlWarning.elements).toHaveSize(2);
    expect(infraWarning.elements).toHaveSize(1);
  });

  it("does not warn for data-cite without a fragment (context-only use)", async () => {
    // data-cite="HTML" (no #) is a context hint that xref uses.
    const warnings = await lint(
      `<p><a data-cite="HTML">event handler</a></p><p><a>event handler</a></p>`,
      {},
      `data-cite="HTML"`
    );
    expect(warnings).toHaveSize(0);
  });

  it("does not warn for specs not in the configured xref list", async () => {
    const warnings = await lint(
      `<p><a data-cite="SOME-OTHER-SPEC#a-fragment">some term</a></p>`
    );
    expect(warnings).toHaveSize(0);
  });

  it("warns for specs in a custom xref array", async () => {
    const warnings = await lint(
      `<p><a data-cite="MYSPEC#some-term">some term</a></p>`,
      { xref: ["MYSPEC"] }
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("MYSPEC");
  });

  it("warns for a spec listed in the specs array of an xref object", async () => {
    const warnings = await lint(
      `<p><a data-cite="MYSPEC#some-term">some term</a></p>
       <p><a data-cite="DOM#eventtarget">EventTarget</a></p>`,
      { xref: { profile: "web-platform", specs: ["MYSPEC"] } }
    );
    expect(warnings).toHaveSize(2);
    expect(warnings.some(w => w.message.includes("MYSPEC"))).toBeTrue();
    expect(warnings.some(w => w.message.includes("DOM"))).toBeTrue();
  });

  it("ignores elements with class='lint-ignore'", async () => {
    const warnings = await lint(`
      <p><a class="lint-ignore" data-cite="HTML#the-a-element">a element</a></p>
      <p><a data-cite="HTML#the-p-element">p element</a></p>`);
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements).toHaveSize(1);
    expect(warnings[0].elements[0].dataset.cite).toBe("HTML#the-p-element");
  });

  it("matches the spec key case-insensitively in data-cite and in the xref config", async () => {
    const lowerCite = await lint(
      `<p><a data-cite="html#the-a-element">a element</a></p>`
    );
    expect(lowerCite).toHaveSize(1);
    expect(lowerCite[0].message).toContain("HTML");

    const lowerConfig = await lint(
      `<p><a data-cite="MYSPEC#some-term">some term</a></p>`,
      { xref: ["myspec"] }
    );
    expect(lowerConfig).toHaveSize(1);
  });

  it("handles informative prefix '?' in data-cite value", async () => {
    const warnings = await lint(
      `<p><a data-cite="?HTML#the-a-element">a element</a></p>`
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("HTML");
  });

  it("does not warn for dfn elements with data-cite fragment", async () => {
    const warnings = await lint(
      `<p><dfn data-cite="WEBIDL#dfn-interface">interface</dfn></p>`
    );
    expect(warnings).toHaveSize(0);
  });

  it("flags only the anchor when a dfn and an anchor share a data-cite spec", async () => {
    const warnings = await lint(`
      <p><dfn data-cite="WEBIDL#dfn-interface">interface</dfn></p>
      <p><a data-cite="WEBIDL#dfn-interface">interface</a></p>`);
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements).toHaveSize(1);
    expect(warnings[0].elements[0].tagName).toBe("A");
  });

  it("does not warn for self-referencing data-cite (data-cite='#foo')", async () => {
    const warnings = await lint(`
      <dfn id="something">something</dfn>
      <p><a data-cite="#something">something</a></p>`);
    expect(warnings).toHaveSize(0);
  });
});
