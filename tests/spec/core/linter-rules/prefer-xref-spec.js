"use strict";

import {
  flushIframes,
  makeRSDoc,
  makeStandardOps,
  warningFilters,
} from "../../SpecHelper.js";

describe("Core — linter-rules - prefer-xref", () => {
  const name = "core/linter-rules/prefer-xref";
  const xrefUrl = `${location.origin}/tests/data/xref/empty.json`;
  const localBiblio = Object.fromEntries(
    [
      "HTML",
      "html",
      "INFRA",
      "infra",
      "WEBIDL",
      "webidl",
      "DOM",
      "MYSPEC",
      "SOME-OTHER-SPEC",
      "__SPEC__",
    ].map(key => [
      key,
      {
        id: key,
        href: `https://example.com/${key.toLowerCase()}/`,
        title: key,
      },
    ])
  );
  const lintWarnings = warningFilters.filter(name);
  let lastDoc;

  afterAll(() => {
    flushIframes();
  });

  /** Points xref at an empty local response so no lookup reaches the network. */
  function withLocalXref(xref) {
    if (xref === true || xref === false) return xref;
    if (typeof xref === "string") return { profile: xref, url: xrefUrl };
    if (Array.isArray(xref)) return { specs: xref, url: xrefUrl };
    return { url: xrefUrl, ...xref };
  }

  /**
   * @param {string} html content placed inside a section
   * @param {object} [conf] overrides for the default config
   * @param {string} [sectionAttrs] attributes for the wrapping section
   */
  async function lint(html, conf = {}, sectionAttrs = "") {
    const body = `<section ${sectionAttrs}><h2>Test</h2>${html}</section>`;
    const ops = makeStandardOps(
      {
        lint: { "prefer-xref": true },
        localBiblio,
        ...conf,
        xref: withLocalXref(conf.xref ?? "web-platform"),
      },
      body
    );
    const doc = await makeRSDoc(ops);
    const fetches = doc.defaultView.performance
      .getEntriesByType("resource")
      .filter(
        entry =>
          entry.initiatorType === "fetch" &&
          /^https:\/\/(respec\.org|api\.specref\.org)\//.test(entry.name)
      );
    expect(fetches.map(entry => entry.name)).toEqual([]);
    lastDoc = doc;
    return lintWarnings(doc);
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
      `<p><a data-cite="HTML">event handler</a></p>`,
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

  it("warns for a fragment citation inherited from an ancestor data-cite", async () => {
    const warnings = await lint(
      `<p><a data-cite="#the-a-element">a element</a></p>`,
      {},
      `data-cite="HTML"`
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("HTML");
    expect(warnings[0].elements).toHaveSize(1);
  });

  it("still warns for a direct fragment citation that has its own data-link-type", async () => {
    const warnings = await lint(
      `<p><a data-cite="HTML#the-a-element" data-link-type="element">a element</a></p>`
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements).toHaveSize(1);
  });

  it("still warns for a direct fragment citation written inside a dfn", async () => {
    const warnings = await lint(
      `<p><dfn>the <a data-cite="HTML#the-a-element">a</a> element</dfn></p>`
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements).toHaveSize(1);
  });

  it("does not warn for an inherited fragment citation on a spec outside xref", async () => {
    const warnings = await lint(
      `<p><a data-cite="#a-fragment">some term</a></p>`,
      {},
      `data-cite="SOME-OTHER-SPEC"`
    );
    expect(warnings).toHaveSize(0);
  });

  it("does not warn for a link that xref resolved", async () => {
    const warnings = await lint(`<p><a id="resolved">list</a></p>`, {
      xref: {
        url: `${location.origin}/tests/data/xref/prefer-xref.json`,
        specs: ["INFRA"],
      },
    });
    expect(
      lastDoc.getElementById("resolved").hasAttribute("data-cite")
    ).toBeTrue();
    expect(warnings).toHaveSize(0);
  });

  it("warns for an inherited fragment citation with its own data-link-type that xref could not resolve", async () => {
    const warnings = await lint(
      `<p><a data-cite="#the-a-element" data-link-type="element">a element</a></p>`,
      {},
      `data-cite="HTML"`
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements).toHaveSize(1);
  });

  it("ignores an anchor with data-cite-frag but no data-cite", async () => {
    const warnings = await lint(`
      <p><a href="#foo" data-cite-frag="foo">local</a></p>
      <p><a data-cite="HTML#the-a-element">a element</a></p>`);
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements).toHaveSize(1);
  });

  it("warns for an inherited fragment citation written inside a plain dfn", async () => {
    const warnings = await lint(
      `<p><dfn>the <a data-cite="#the-a-element">a</a> element</dfn></p>`,
      {},
      `data-cite="HTML"`
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements).toHaveSize(1);
  });

  it("does not warn for the copies of xref-resolved links in the IDL index", async () => {
    const warnings = await lint(
      `<pre class="idl">
[Exposed=Window]
interface Foo {
  attribute Promise&lt;undefined&gt; bar;
};
</pre></section><section id="idl-index"></section><section id="conformance"><h2>Conformance</h2>`,
      {
        xref: {
          url: `${location.origin}/tests/data/xref/prefer-xref.json`,
          specs: ["WEBIDL"],
        },
      }
    );
    const copies = [
      ...lastDoc.querySelectorAll("#actual-idl-index a[data-cite]"),
    ].filter(link => link.textContent === "Promise");
    expect(copies).toHaveSize(1);
    expect(warnings).toHaveSize(0);
  });

  it("does not warn for self-referencing data-cite (data-cite='#foo')", async () => {
    const warnings = await lint(`
      <dfn id="something">something</dfn>
      <p><a data-cite="#something">something</a></p>`);
    expect(warnings).toHaveSize(0);
  });
});
