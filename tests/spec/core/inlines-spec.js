"use strict";

import {
  errorFilters,
  flushIframes,
  makeRSDoc,
  makeStandardOps,
  warningFilters,
} from "../SpecHelper.js";
import { clearHeadingsData } from "../../../src/core/xref-headings-db.js";

const inlinesWarningsFilter = warningFilters.filter("core/inlines");

describe("Core - Inlines", () => {
  afterAll(flushIframes);
  beforeEach(clearHeadingsData);
  it("processes inline cite content", async () => {
    const body = `
      <section id="conformance">
        <p>[[dom]] and [[html]] are normative in normative section.</p>
        <p>Normative section can have informative refs [[?infra]].</p>
        <p>Adding a MUST, MAY, SHOULD, adds RFC2119.</p>
      </section>
      <section class="informative">
        <p>[[webidl]] is informative.</p>
        <p id="illegal">A normative reference in informative section [[!svg]] is illegal.
        But we keep it as normative and emit a warning.</p>
        <p id="illegal-no-warn">A normative reference in informative section [[dom]] is illegal.
        But as it is already declared as normative above, we keep it as normative and do not emit warning.</p>
      </section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);

    const norm = [...doc.querySelectorAll("#normative-references dt")];
    expect(norm.map(el => el.textContent)).toEqual([
      "[dom]",
      "[html]",
      "[RFC2119]", // added by conformance section
      "[RFC8174]", // added by conformance section
      "[svg]",
    ]);

    const inform = [...doc.querySelectorAll("#informative-references dt")];
    expect(inform).toHaveSize(2);
    expect(inform.map(el => el.textContent)).toEqual(["[infra]", "[webidl]"]);

    const links = [...doc.querySelectorAll("section cite a")];
    expect(links).toHaveSize(8);
    expect(links[0].textContent).toBe("RFC2119");
    expect(links[0].getAttribute("href")).toBe("#bib-rfc2119");
    expect(links[0].dataset.linkType).toBe("biblio");
    expect(links[1].textContent).toBe("RFC8174");
    expect(links[1].getAttribute("href")).toBe("#bib-rfc8174");
    expect(links[2].textContent).toBe("dom");
    expect(links[2].getAttribute("href")).toBe("#bib-dom");
    expect(links[6].textContent).toBe("svg");
    expect(links[6].getAttribute("href")).toBe("#bib-svg");

    const illegalCite = doc.querySelector("#illegal cite");
    expect(illegalCite.classList.contains("respec-offending-element")).toBe(
      true
    );

    const illegalCiteNoWarn = doc.querySelector("#illegal-no-warn cite");
    expect(illegalCiteNoWarn.classList).not.toContain(
      "respec-offending-element"
    );
  });

  it("does not add self-citation to bibliography when [[shortName]] used", async () => {
    // Regression test for https://github.com/w3c/respec/issues/2363.
    // A spec citing itself via [[shortName]] should not appear in its own
    // bibliography. Instead, the inline renders as <cite> with the spec title.
    // Case-insensitive matching: [[SELF-SPEC]] must also be detected.
    const body = `
      <h1 id="title">My Spec</h1>
      <section id="conformance">
        <p id="test">
          [[self-spec]] and [[SELF-SPEC]] are this spec. [[html]] is external.
        </p>
      </section>
    `;
    const ops = makeStandardOps({ shortName: "self-spec" }, body);
    const doc = await makeRSDoc(ops);

    // Both casings render as <cite> with the spec title (no nested <a>)
    const cites = [...doc.querySelectorAll("#test cite:not(:has(a))")];
    expect(cites).toHaveSize(2);
    cites.forEach(cite => {
      expect(cite.textContent).toBe("My Spec");
      expect(cite.title).toBe("self-spec");
    });

    const normDts = [...doc.querySelectorAll("#normative-references dt")];
    const normKeys = normDts.map(dt => dt.textContent.trim());
    // External reference must appear
    expect(normKeys).toContain("[html]");
    // Self-citation must NOT appear in the bibliography
    expect(normKeys).not.toContain("[self-spec]");
    expect(normKeys).not.toContain("[SELF-SPEC]");
  });

  it("processes inline cite content with aliasing", async () => {
    const body = `
      <section id="test" class="normative">
        <p>[[html|not JSX]]</p>
      </section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);

    const norm = [...doc.querySelectorAll("#normative-references dt")];
    expect(norm.map(el => el.textContent)).toEqual(["[html]"]);

    const ref = doc.querySelector("#test p");
    const link = doc.querySelector("#test cite a");
    expect(ref.textContent).toBe("not JSX");
    expect(ref.textContent).toBe(link.textContent);
    expect(link.getAttribute("href")).toBe("#bib-html");
    expect(link.dataset.linkType).toBe("biblio");
  });

  it("processes abbr and rfc2119 content", async () => {
    const body = `
      <section id='inlines'>
        <p><abbr title='ABBR-TIT'>ABBR</abbr> ABBR</p>
        <p>MUST and NOT RECOMMENDED</p>
      </section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);
    const inl = doc.getElementById("inlines");

    const abbr = inl.querySelectorAll("abbr[title='ABBR-TIT']");
    expect(abbr).toHaveSize(2);
    expect([...abbr].every(({ textContent: t }) => t === "ABBR")).toBeTruthy();

    const rfc2119 = [...inl.querySelectorAll("em.rfc2119")];
    expect(rfc2119).toHaveSize(2);
    expect(rfc2119[0].textContent).toBe("MUST");
    expect(rfc2119[1].textContent).toBe("NOT RECOMMENDED");
  });

  it("excludes generating abbr elements when .exclude class is present", async () => {
    const body = `
      <section>
        <h2>
          <abbr title="excluded" class="exclude">
            EXCLUDE
          </abbr>
          <abbr title="  included  abbr  ">
            INCLUDE
          </abbr>
        </h2>
        <p id="test">
          EXCLUDE INCLUDE
        </p>
      </section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);
    const abbrs = doc.querySelectorAll("#test abbr");
    expect(abbrs).toHaveSize(1);

    const abbr = abbrs.item(0);
    expect(abbr.title).toBe("included abbr");
  });

  it("excludes generating abbr elements in svg content", async () => {
    const body = `
      <section>
        <h2>
          <abbr title="expanded abbreviation">
            EA
          </abbr>
        </h2>
        <div id="test">
          <svg version="1.1"
            xmlns="http://www.w3.org/2000/svg">
            <text>SVG EA</text>
          </svg>
          <p>HTML EA</p>
        </div>
      </section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);
    const abbrs = doc.querySelectorAll("#test abbr");
    expect(abbrs).toHaveSize(1);

    const abbr = abbrs.item(0);
    expect(abbr.title).toBe("expanded abbreviation");
  });

  it("processes inline variable syntax", async () => {
    const body = `
      <section>
        <p id="a1">TEXT |variable: Type| TEXT</p>
        <p id="a2">TEXT |variable with spaces:Type| TEXT</p>
        <p id="a3">TEXT |with spaces :  Type| TEXT</p>
        <p id="e">TEXT |p| TEXT </p>
      </section>
      <section>
        <p id="a4">TEXT |with spaces :  Type with spaces| TEXT</p>
        <p id="a5">TEXT |typeWithQuotes: "valid" or "invalid"| TEXT</p>
        <p id="b">TEXT |variable| TEXT</p>
        <p id="c">TEXT | ignored | TEXT</p>
        <p id="d">TEXT|ignore: Ignore|TEXT</p>
        <p id="f">TEXT |p: Type with spaces| TEXT </p>
        <p id="g"> |p: Type with spaces| and |var1| and |var2:Type| </p>
      </section>
      <section>
        <p id="h"> TEXT |var: Generic&lt;int&gt;| TEXT |var2: Generic&lt;unsigned short int&gt;| </p>
      </section>
      <section>
        <p id="nulls"> |var 1: null type spaces?| and |var 2 : NullableType?| and |var 3: Generic&lt;NullableType?&gt;|</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));

    const a1 = doc.querySelector("#a1 var");
    expect(a1.textContent).toBe("variable");
    expect(a1.dataset.type).toBe("Type");

    const a2 = doc.querySelector("#a2 var");
    expect(a2.textContent).toBe("variable with spaces");
    expect(a2.dataset.type).toBe("Type");
    const a3 = doc.querySelector("#a3 var");
    expect(a3.textContent).toBe("with spaces");
    expect(a3.dataset.type).toBe("Type");

    const a4 = doc.querySelector("#a4 var");
    expect(a4.textContent).toBe("with spaces");
    expect(a4.dataset.type).toBe("Type with spaces");

    const a5 = doc.querySelector("#a5 var");
    expect(a5.textContent).toBe("typeWithQuotes");
    expect(a5.dataset.type).toBe(`"valid" or "invalid"`);

    const b = doc.querySelector("#b var");
    expect(b.textContent).toBe("variable");
    expect(b.dataset.type).toBeUndefined();

    expect(doc.querySelector("#c var")).toBeFalsy();
    expect(doc.querySelector("#d var")).toBeFalsy();

    const e = doc.querySelector("#e var");
    expect(e.textContent).toBe("p");
    expect(e.dataset.type).toBeUndefined();
    const f = doc.querySelector("#f var");
    expect(f.textContent).toBe("p");
    expect(f.dataset.type).toBe("Type with spaces");

    const g = doc.querySelectorAll("#g var");
    expect(g[0].textContent).toBe("p");
    expect(g[0].dataset.type).toBe("Type with spaces");
    expect(g[1].textContent).toBe("var1");
    expect(g[1].dataset.type).toBeUndefined();
    expect(g[2].textContent).toBe("var2");
    expect(g[2].dataset.type).toBe("Type");

    const h = doc.querySelectorAll("#h var");
    expect(h[0].textContent).toBe("var");
    expect(h[0].dataset.type).toBe("Generic<int>");
    expect(h[1].textContent).toBe("var2");
    expect(h[1].dataset.type).toBe("Generic<unsigned short int>");

    const nulls = doc.querySelectorAll("#nulls > var");
    expect(nulls).toHaveSize(3);
    expect(nulls[0].textContent).toBe("var 1");
    expect(nulls[0].dataset.type).toBe("null type spaces?");
    expect(nulls[1].textContent).toBe("var 2");
    expect(nulls[1].dataset.type).toBe("NullableType?");
    expect(nulls[2].textContent).toBe("var 3");
    expect(nulls[2].dataset.type).toBe("Generic<NullableType?>");
  });

  it("expands inline references and they get classified as normative/informative correctly", async () => {
    const config = {
      localBiblio: {
        "payment-request": {
          title: "Payment Request API",
          href: "https://www.w3.org/TR/payment-request/",
        },
        dom: { title: "DOM Standard", href: "https://dom.spec.whatwg.org/" },
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
        html: {
          title: "HTML Standard",
          href: "https://html.spec.whatwg.org/multipage/",
        },
      },
    };
    const body = `
      <section id="test">
      <section id="conformance">[[[html]]]</section>
      <section class="informative">
          <p>[[[dom]]]</a></p>
          <p id="not-found">[[[not-found]]]</p>
      </section>
      <p>[[[fetch]]] and [[[?payment-request]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const refs = doc.querySelectorAll("#test a[href]:not(.self-link)");
    expect(refs[0].textContent).toBe("HTML Standard");
    expect(refs[1].textContent).toBe("DOM Standard");
    expect(refs[2].textContent).toBe("Fetch Standard");
    expect(refs[3].textContent).toBe("Payment Request API");
    const norm = [...doc.querySelectorAll("#normative-references dt")];
    expect(norm).toHaveSize(2);
    expect(norm.map(el => el.textContent)).toEqual(["[fetch]", "[html]"]);

    const inform = [...doc.querySelectorAll("#informative-references dt")];
    expect(inform).toHaveSize(3);
    expect(inform.map(el => el.textContent)).toEqual([
      "[dom]",
      "[not-found]",
      "[payment-request]",
    ]);

    const notFound = doc.querySelector("#not-found");
    expect(notFound).toBeTruthy();
    expect(notFound.textContent).toBe("[[[not-found]]]");
  });

  it("classifies [[[!SPEC#id]]] as normative and [[[?SPEC#id]]] as informative", async () => {
    const config = {
      localBiblio: {
        "the-spec": {
          id: "the-spec",
          title: "The Spec",
          href: "https://example.com/",
        },
        "other-spec": {
          id: "other-spec",
          title: "Other Spec",
          href: "https://example.com/other",
        },
      },
    };
    const body = `
      <section id="test">
        <section id="conformance">
          <p id="norm-frag">[[[!the-spec#some-id]]]</p>
          <p id="inform-frag">[[[?other-spec#some-id]]]</p>
        </section>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));

    // [[[!the-spec#some-id]]] → normative (! prefix in normative section = normative)
    const normAnchor = doc.querySelector("#norm-frag a");
    expect(normAnchor).toBeTruthy();
    expect(normAnchor.textContent).toBe("The Spec");

    const norm = [...doc.querySelectorAll("#normative-references dt")];
    expect(norm.map(el => el.textContent)).toContain("[the-spec]");

    // [[[?other-spec#some-id]]] → informative (? prefix overrides normative section)
    const informAnchor = doc.querySelector("#inform-frag a");
    expect(informAnchor).toBeTruthy();
    expect(informAnchor.textContent).toBe("Other Spec");

    const inform = [...doc.querySelectorAll("#informative-references dt")];
    expect(inform.map(el => el.textContent)).toContain("[other-spec]");
  });

  it("supports [[[?SPEC#id|alias]]] and [[[?SPEC|alias]]] with informative classification", async () => {
    const config = {
      localBiblio: {
        "the-spec": {
          id: "the-spec",
          title: "The Spec",
          href: "https://example.com/",
        },
        "other-spec": {
          id: "other-spec",
          title: "Other Spec",
          href: "https://example.com/other",
        },
      },
    };
    const body = `
      <section id="test">
        <section id="conformance">
          <p id="inform-alias">[[[?the-spec#some-id|custom link text]]]</p>
          <p id="inform-no-frag">[[[?other-spec|just the spec]]]</p>
        </section>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));

    // Alias text should be used instead of spec title
    const aliasAnchor = doc.querySelector("#inform-alias a");
    expect(aliasAnchor).toBeTruthy();
    expect(aliasAnchor.textContent).toBe("custom link text");

    const noFragAnchor = doc.querySelector("#inform-no-frag a");
    expect(noFragAnchor).toBeTruthy();
    expect(noFragAnchor.textContent).toBe("just the spec");

    // Both should be classified as informative
    const inform = [...doc.querySelectorAll("#informative-references dt")];
    expect(inform.map(el => el.textContent)).toContain("[the-spec]");
    expect(inform.map(el => el.textContent)).toContain("[other-spec]");
  });

  it("shows matched text as fallback for [[[not-found|Custom Text]]]", async () => {
    const body = `
      <section id="test" class="informative">
        <p id="output">[[[not-found|Custom Text]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps({}, body));
    const output = doc.querySelector("#output");
    expect(output).toBeTruthy();
    // When the spec is not found, the original matched text is shown
    expect(output.textContent.trim()).toBe("[[[not-found|Custom Text]]]");
  });

  it("links to specific section of another spec using [[[SPEC#id]]] syntax", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="output">[[[fetch#data-fetch]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#data-fetch");
    // Local fixture returns { number: "4.1", title: "Fetching data" }
    expect(anchor.textContent).toBe("§ 4.1 Fetching data");
  });

  it("uses heading text from API for [[[SPEC#id]]] when available", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="output">[[[fetch#fetching]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#fetching");
    // Local fixture returns { number: "4", title: "Fetching" }
    // showing "<bdi class=secno>4 </bdi>Fetching"
    const secno1 = anchor.querySelector("bdi.secno");
    expect(secno1).toBeTruthy();
    expect(secno1.textContent).toBe("4 ");
    expect(anchor.textContent).toBe("§ 4 Fetching");
  });

  it("uses xref.headingApiUrl to fetch heading texts for [[[SPEC#id]]]", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="output">[[[fetch#fetching]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#fetching");
    // Local fixture returns { number: "4", title: "Fetching" }
    const secno2 = anchor.querySelector("bdi.secno");
    expect(secno2).toBeTruthy();
    expect(secno2.textContent).toBe("4 ");
    expect(anchor.textContent).toBe("§ 4 Fetching");
  });

  it("prefixes [[[SPEC#id]]] with § even when the section has no number", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="output">[[[fetch#acknowledgments]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#acknowledgments");
    // Local fixture returns { number: null, title: "Acknowledgments" }
    expect(anchor.classList).toContain("sec-ref");
    expect(anchor.querySelector("bdi.secno")).toBeNull();
    expect(anchor.textContent).toBe("§ Acknowledgments");
  });

  it("does not prefix [[[SPEC#id]]] with § when the headings API fails", async () => {
    const config = {
      xref: {
        headingApiUrl: `${location.origin}/tests/data/does-not-exist-404.json`,
      },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="output">[[[fetch#data-fetch]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#data-fetch");
    // API failed → falls back to the spec title set by core/data-cite, with no "§".
    expect(anchor.textContent).toBe("Fetch Standard");
    // Fallback is the spec link, not a section reference — no sec-ref class.
    expect(anchor.classList).not.toContain("sec-ref");
  });

  it("prefers alias text over heading text for [[[SPEC#id|text]]]", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="with-alias">[[[fetch#fetching|custom text]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#with-alias a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#fetching");
    expect(anchor.textContent).toBe("custom text");
  });

  it("does not add [[[SPEC#id]]] section links to dfn-index as external definitions", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="index"></section>
      <section id="test">
        <p id="output">[[[fetch#data-fetch]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    // Section link should be resolved correctly (heading from local fixture)
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#data-fetch");
    expect(anchor.textContent).toBe("§ 4.1 Fetching data");
    // But it must NOT appear in the dfn-index "Terms defined by reference" table
    const externalTerms = doc.querySelectorAll(
      "#index-defined-elsewhere li[data-spec]"
    );
    expect(externalTerms.length).toBe(0);
  });

  it("supports alias text with [[[SPEC#id|text]]] syntax", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="alias">[[[fetch#data-fetch|fetching data]]]</p>
        <p id="no-alias">[[[fetch#data-fetch]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const aliasAnchor = doc.querySelector("#alias a[href]");
    expect(aliasAnchor).toBeTruthy();
    expect(aliasAnchor.href).toBe("https://fetch.spec.whatwg.org/#data-fetch");
    expect(aliasAnchor.textContent).toBe("fetching data");

    const noAliasAnchor = doc.querySelector("#no-alias a[href]");
    expect(noAliasAnchor).toBeTruthy();
    // heading from local fixture: { number: "4.1", title: "Fetching data" }
    expect(noAliasAnchor.textContent).toBe("§ 4.1 Fetching data");
  });

  it("supports alias text with [[[SPEC|text]]] syntax (no fragment)", async () => {
    const config = {
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="alias">[[[fetch|Custom Fetch Link]]]</p>
        <p id="no-alias">[[[fetch]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const aliasAnchor = doc.querySelector("#alias a[href]");
    expect(aliasAnchor).toBeTruthy();
    expect(aliasAnchor.href).toBe("https://fetch.spec.whatwg.org/");
    expect(aliasAnchor.textContent).toBe("Custom Fetch Link");

    const noAliasAnchor = doc.querySelector("#no-alias a[href]");
    expect(noAliasAnchor).toBeTruthy();
    expect(noAliasAnchor.textContent).toBe("Fetch Standard");
  });

  it("supports alias text with [[[#id|text]]] for in-document links", async () => {
    const body = `
      <section id="my-section">
        <h2>My Section Heading</h2>
        <p>Some content.</p>
      </section>
      <section>
        <h2>References</h2>
        <p id="output">[[[#my-section|see this section]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const anchor = doc.querySelector("#output a[href='#my-section']");
    expect(anchor).toBeTruthy();
    expect(anchor.textContent).toBe("see this section");
  });

  it("processes backticks in [[[#id|`code`]]] alias text", async () => {
    const body = `
      <section id="my-section">
        <h2>My Section Heading</h2>
      </section>
      <section>
        <h2>References</h2>
        <p id="output">[[[#my-section|the \`display\` property]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const anchor = doc.querySelector("#output a[href='#my-section']");
    expect(anchor).toBeTruthy();
    expect(anchor.querySelector("code").textContent).toBe("display");
    expect(anchor.textContent).toBe("the display property");
  });

  it("processes backticks amid surrounding, multi-line text in [[[#id|…]]]", async () => {
    const body = `
      <section id="my-section">
        <h2>My Section Heading</h2>
      </section>
      <section>
        <h2>References</h2>
        <p id="output">[[[#my-section|foo
          \`code\` bar
        ]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const anchor = doc.querySelector("#output a[href='#my-section']");
    expect(anchor).toBeTruthy();
    const codes = anchor.querySelectorAll("code");
    expect(codes).toHaveSize(1);
    expect(codes[0].textContent).toBe("code");
    expect(anchor.textContent).toContain("foo");
    expect(anchor.textContent).toContain("bar");
  });

  it("processes backticks in [[[SPEC#id|`code`]]] alias text", async () => {
    const config = {
      xref: { headingApiUrl: `${location.origin}/tests/data/headings.json` },
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="output">[[[fetch#data-fetch|the \`fetch\` method]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/#data-fetch");
    expect(anchor.querySelector("code").textContent).toBe("fetch");
    expect(anchor.textContent).toBe("the fetch method");
  });

  it("processes backticks in [[[SPEC|`code`]]] alias text", async () => {
    const config = {
      localBiblio: {
        fetch: {
          title: "Fetch Standard",
          href: "https://fetch.spec.whatwg.org/",
        },
      },
    };
    const body = `
      <section id="test">
        <p id="output">[[[fetch|the \`fetch\` spec]]]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const anchor = doc.querySelector("#output a[href]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toBe("https://fetch.spec.whatwg.org/");
    expect(anchor.querySelector("code").textContent).toBe("fetch");
    expect(anchor.textContent).toBe("the fetch spec");
  });

  it("allows [[[#...]]] to be a general expander for ids in document", async () => {
    /** @param {string} text */
    function generateDataIncludeUrl(text) {
      return `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
    }
    const body = `
      <section id="section">
        <h2>section heading</h2>
        <figure id="figure">
          <figcaption>figure caption</figcaption>
        </figure>
        <aside class="example" id="example-aside_thing" title="aside"></aside>
        <pre class="example" id="example-pre" title="pre">
        </pre>
        <section data-include="${generateDataIncludeUrl(
          `## Example Dynamic\nA dynamically generated heading`
        )}" data-include-format="markdown"></section>
      </section>
      <p id="output">
        [[[#section]]]
        [[[#figure]]]
        [[[#example-aside_thing]]]
        [[[#example-pre]]]
        [[[#example-dynamic]]]
        [[[#does-not-exist]]]
      </p>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const anchors = doc.querySelectorAll("#output a");
    expect(anchors).toHaveSize(6);
    const [section, figure, exampleAside, examplePre, exampleDynamic] = anchors;
    expect(section.textContent).toBe("1. section heading");
    expect(section.classList).toContain("sec-ref");
    expect(figure.textContent).toBe("Figure 1");
    expect(figure.classList).toContain("fig-ref");
    expect(exampleAside.textContent).toBe("Example 1");
    expect(exampleAside.classList).toContain("box-ref");
    expect(examplePre.textContent).toBe("Example 2");
    expect(examplePre.classList).toContain("box-ref");
    expect(exampleDynamic.textContent).toContain("Example Dynamic");
    expect(exampleDynamic.classList).toContain("sec-ref");

    const badOne = doc.querySelector("#output a.respec-offending-element");
    expect(badOne.textContent).toBe("#does-not-exist");
  });

  it("does not process [[[#id#invalid]]] with multiple hash fragments", async () => {
    const body = `
      <section id="section"><h2>Section</h2></section>
      <p id="output">[[[#section#invalid]]]</p>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const output = doc.getElementById("output");
    expect(output.querySelector("a")).toBeNull();
    expect(output.textContent.trim()).toBe("[[[#section#invalid]]]");
  });

  it("proceseses backticks inside [= =] inline links", async () => {
    const body = `
      <section>
        <p>
          <dfn><code>link</code> element</dfn>
          <dfn>some \`Coded\` thing</dfn>
        </p>
        <p id="inlines">
          [= \`link\` element =] and [= some \`Coded\` thing =]
        </p>
        <p id="multiline">
        [=environment
            settings
          object /
          cross-origin
          isolated
          capability =]
        </p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const [linkElement, someCodedThing] = doc.querySelectorAll("#inlines a");

    expect(linkElement.getAttribute("href")).toBe("#dfn-link-element");
    const linkCodeElem = linkElement.querySelector("code");
    expect(linkCodeElem.textContent).toBe("link");

    expect(someCodedThing.getAttribute("href")).toBe("#dfn-some-coded-thing");
    const codedThingCodeElem = someCodedThing.querySelector("code");
    expect(codedThingCodeElem.textContent).toBe("Coded");

    const crossIsoCapLink = doc.querySelector("#multiline a");
    expect(crossIsoCapLink.hash).toBe(
      "#concept-settings-object-cross-origin-isolated-capability"
    );
  });

  it("proceseses `backticks` as code", async () => {
    const body = `
      <section>
        <p id="simple">Return \`null\`.</p>
        <p id="multi">Return \`123\` or \`undefined\` or \`this
          particular string\`.
        </p>
        <p id="no-match">Return \`\`\`don't match this code blocks\`\`\`</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));

    // simple case
    const simple = doc.querySelector("#simple code");
    expect(simple).toBeTruthy();
    expect(simple.textContent).toBe("null");

    // multi per line
    const multi = doc.querySelectorAll("#multi code");
    expect(multi).toHaveSize(3);
    expect(multi[0].textContent).toBe("123");
    expect(multi[1].textContent).toBe("undefined");
    expect(multi[2].textContent.endsWith("string")).toBeTruthy();

    // no-match
    expect(doc.querySelector("#no-match code")).toBeNull();
  });

  it('processes inline {{"Exceptions"}}', async () => {
    const body = `
      <section>
        <p id="test"> {{
          "SyntaxError"
        }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const syntaxErrorAnchor = doc.querySelector("#test a");
    expect(syntaxErrorAnchor.href).toBe(
      "https://webidl.spec.whatwg.org/#syntaxerror"
    );
  });

  it("processes inline [^element^] and hierarchies.", async () => {
    const body = `
      <section>
        <p id="test">[^body^]</p>
        <p id="test2">[^iframe/allow^]</p>
        <p id="test3">[^ html-global/inputmode/text ^]</p>
        <p id="test4">[^ /role ^]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps({ xref: ["HTML"] }, body));
    const bodyAnchor = doc.querySelector("#test a");
    expect(bodyAnchor.hash).toBe("#the-body-element");
    const iframeAllowAnchor = doc.querySelector("#test2 a");
    expect(iframeAllowAnchor.textContent).toBe("allow");
    expect(iframeAllowAnchor.hash).toBe("#attr-iframe-allow");
    const inputModeAnchor = doc.querySelector("#test3 a");
    expect(inputModeAnchor.textContent).toBe("text");
    expect(inputModeAnchor.hash).toBe("#attr-inputmode-keyword-text");
    const roleAttribute = doc.querySelector("#test4 a");
    expect(roleAttribute.textContent).toBe("role");
    expect(roleAttribute.hash).toBe("#attr-aria-role");
  });

  it("processes [= BikeShed style inline links =]", async () => {
    const body = `
      <section data-cite="INFRA">
        <p id="definitions">
          <dfn data-lt="definition alias">link to definition</dfn>
        </p>
        <p id="simple-links">
          [= link
          to
          definition =]

          <!-- plural case -->
          [= link
          to
          definitions =]

          [= definition alias =]
        </p>

        <p id="qualified" data-cite="DOM">
          [= AbortSignal/add =]
        </p>

        <p id="overmatch">
          [=set / For each=] [= map / For each =]
        </p>

        <p id="multiline">
          [=   map /
          For each=]
          [=
            list/
          For each
          =]
        </p>

        <p id="alias">
          [= code point| Unicode code point =]
          [= iteration/break|break out of iteration =]
        </p>
        <p id="deep-for" data-cite="streams">
        [= ReadableStream / set
          up / pullAlgorithm=]
        </p>
      </section>
    `;
    const config = { xref: true };
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const dfnId = doc.querySelector("#definitions dfn").id;
    const anchors = doc.querySelectorAll("#simple-links a");
    const expectedAnchor = `#${dfnId}`;
    expect(anchors).toHaveSize(3);
    for (const a of anchors) {
      expect(a.getAttribute("href")).toBe(expectedAnchor);
      expect(a.dataset.linkFor).toBeUndefined();
    }

    // Qualified (link is "for" something)
    const qualifiedAnchor = doc.querySelector("#qualified a");
    expect(qualifiedAnchor.href).toBe(
      "https://dom.spec.whatwg.org/#abortsignal-add"
    );
    expect(qualifiedAnchor.dataset.linkFor).toBe("AbortSignal");

    // overmatch protection - two per line.
    const [setForEach, mapForEach] = doc.querySelectorAll("#overmatch a");
    expect(setForEach.href).toBe("https://infra.spec.whatwg.org/#list-iterate");
    expect(mapForEach.href).toBe("https://infra.spec.whatwg.org/#map-iterate");

    // qualified multiline
    const [multiListForEach, multiMapForEach] =
      doc.querySelectorAll("#overmatch a");
    expect(multiListForEach.href).toBe(
      "https://infra.spec.whatwg.org/#list-iterate"
    );
    expect(multiMapForEach.href).toBe(
      "https://infra.spec.whatwg.org/#map-iterate"
    );

    // term aliasing
    const [codePoint, iterationBreak] = doc.querySelectorAll("#alias a");
    expect(codePoint.textContent).toBe("Unicode code point");
    expect(codePoint.hash).toBe("#code-point");
    expect(iterationBreak.textContent).toBe("break out of iteration");
    expect(iterationBreak.hash).toBe("#iteration-break");

    // Deep for= parts
    const pullAlgorithm = doc.querySelector("#deep-for a");
    expect(pullAlgorithm.hash).toBe("#readablestream-set-up-pullalgorithm");
  });

  it("allows escaping `/` in [= concept =] links", async () => {
    const body = `<section id="test">
      <dfn>foo/bar</dfn> [= foo\\/bar =]
      [=multipart\\/form-data encoding algorithm=]
    </section>`;
    const ops = makeStandardOps({ xref: ["HTML"] }, body);
    const doc = await makeRSDoc(ops);

    const [localLink, conceptLink] = doc.querySelectorAll("#test a");
    expect(localLink.hash).toBe("#dfn-foo-bar");
    expect(decodeURIComponent(conceptLink.hash)).toBe(
      "#multipart/form-data-encoding-algorithm"
    );
  });

  it("strips possessive suffix from [= term's =] for link resolution", async () => {
    const body = `
      <section id="test">
        <dfn>current settings object</dfn>
        <p id="links">
          [= current settings object's =]
          [= current settings object\u2019s =]
        </p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps({}, body));
    const anchors = doc.querySelectorAll("#links a");
    expect(anchors).toHaveSize(2);
    const dfnId = doc.querySelector("#test dfn").id;
    for (const a of anchors) {
      expect(a.getAttribute("href"))
        .withContext(a.textContent)
        .toBe(`#${dfnId}`);
    }
    // Display text retains possessive form
    expect(anchors[0].textContent).toBe("current settings object's");
    expect(anchors[1].textContent).toBe("current settings object\u2019s");
  });

  it("links {{ Interface/event!!event }} to event-type definitions", async () => {
    const body = `
      <section data-dfn-for="ScreenOrientation">
        <h2><dfn>ScreenOrientation</dfn></h2>
        <dfn id="so-change" data-dfn-type="event" data-dfn-for="ScreenOrientation">change</dfn>
        <p id="test">{{ ScreenOrientation/change!!event }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const para = doc.getElementById("test");
    const anchor = para.querySelector("a");
    expect(anchor).withContext(para.innerHTML).toBeTruthy();
    expect(anchor.dataset.xrefType).toBe("event");
    expect(anchor.dataset.linkFor).toBe("ScreenOrientation");
    expect(anchor.textContent).toBe("change");
    expect(anchor.getAttribute("href")).toBe("#so-change");
  });

  it("resolves {{ Interface/name!!event }} and !!attribute to the event or the attribute of the same name", async () => {
    const body = `
      <section>
        <h2><dfn data-dfn-type="interface">Foo</dfn></h2>
        <dfn id="foo-event" data-dfn-type="event" data-dfn-for="Foo">change</dfn>
        <dfn id="foo-attr" data-dfn-type="attribute" data-dfn-for="Foo">change</dfn>
        <h2><dfn data-dfn-type="interface">Bar</dfn></h2>
        <dfn id="bar-attr" data-dfn-type="attribute" data-dfn-for="Bar">change</dfn>
        <dfn id="bar-event" data-dfn-type="event" data-dfn-for="Bar">change</dfn>
        <p id="fooPlain">{{ Foo/change }}</p>
        <p id="fooEvent">{{ Foo/change!!event }}</p>
        <p id="fooAttr">{{ Foo/change!!attribute }}</p>
        <p id="barPlain">{{ Bar/change }}</p>
        <p id="barEvent">{{ Bar/change!!event }}</p>
        <p id="barAttr">{{ Bar/change!!attribute }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const hrefOf = id => doc.querySelector(`#${id} a`)?.getAttribute("href");
    // Without a hint, the later definition wins, so the earlier one is unreachable.
    expect(hrefOf("fooPlain")).toBe("#foo-attr");
    expect(hrefOf("barPlain")).toBe("#bar-event");
    expect(hrefOf("fooEvent")).toBe("#foo-event");
    expect(hrefOf("fooAttr")).toBe("#foo-attr");
    expect(hrefOf("barEvent")).toBe("#bar-event");
    expect(hrefOf("barAttr")).toBe("#bar-attr");
  });

  it("resolves [= Interface/event =] and {{ Interface/event!!event }} to event definitions", async () => {
    const body = `
      <section>
        <h2><dfn data-dfn-type="interface">ScreenOrientation</dfn></h2>
        <dfn id="so-change" data-dfn-type="event" data-dfn-for="ScreenOrientation">change</dfn>
        <p id="shorthand">[= ScreenOrientation/change =]</p>
        <p id="idl">{{ ScreenOrientation/change!!event }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#shorthand a")?.getAttribute("href")).toBe(
      "#so-change"
    );
    expect(doc.querySelector("#idl a").getAttribute("href")).toBe("#so-change");
  });

  it("keeps !! inside a quoted enum value", async () => {
    const body = `
      <section>
        <h2><dfn data-dfn-type="enum">Example</dfn></h2>
        <dfn data-dfn-type="enum-value" data-dfn-for="Example">"hello!!world"</dfn>
        <p id="test">{{ Example/"hello!!world" }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const para = doc.getElementById("test");
    expect(para.querySelector("a")).withContext(para.innerHTML).toBeTruthy();
    expect(para.textContent).toContain("hello!!world");
    expect(doc.respec.errors.filter(e => e.plugin === "core/inlines")).toEqual(
      []
    );
    expect(inlinesWarningsFilter(doc)).toEqual([]);
  });

  it("warns on unsupported !!type hints and falls back to default", async () => {
    const body = `
      <section>
        <p id="test">{{ Window/event!!nonsense }}</p>
        <p>{{ Window/event!!dfn }} {{ Window/event!!element }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const para = doc.getElementById("test");
    const anchor = para.querySelector("a");
    expect(anchor).withContext(para.innerHTML).toBeTruthy();
    expect(anchor.dataset.xrefType).toBe("attribute|dict-member|const");
    const warnings = inlinesWarningsFilter(doc);
    expect(warnings).toHaveSize(3);
    expect(warnings[0].message).toContain("!!nonsense");
    expect(warnings[1].message).toContain("!!dfn");
    expect(warnings[2].message).toContain("!!element");
    expect(warnings[0].hint).toBe(
      'Supported types: `"attribute"`, `"const"`, `"dict-member"`, or `"event"`.'
    );
  });

  it("processes {{ forContext/term }} IDL", async () => {
    const body = `
      <section>
        <p id="link1">{{ Window.event }}</p>
        <p id="link2">{{ Window/event }}</p>
        <p id="link3">{{ EventTarget/addEventListener(type, callback) }}</p>
        <p id="link4">{{
          Window
          /
          event
        }}</p>
        <p id="link5">{{ ReferrerPolicy/"no-referrer" }}</p>
      </section>
    `;
    const config = { xref: ["DOM", "HTML", "referrer-policy"] };
    const doc = await makeRSDoc(makeStandardOps(config, body));

    expect(doc.getElementById("link1").textContent).toBe("Window.event");
    const [linkWindow, linkWindowEvent] = doc.querySelectorAll("#link1 a");
    expect(linkWindow.hash).toBe("#window");
    expect(linkWindowEvent.hash).toBe("#dom-window-event");

    expect(doc.getElementById("link2").textContent).toBe("event");
    expect(doc.querySelector("#link2 a").hash).toBe("#dom-window-event");

    expect(doc.getElementById("link3").textContent).toBe(
      "addEventListener(type, callback)"
    );
    expect(doc.querySelector("#link3 a").hash).toBe(
      "#dom-eventtarget-addeventlistener"
    );

    expect(doc.getElementById("link4").textContent).toBe("event");
    expect(doc.querySelector("#link4 a").hash).toBe("#dom-window-event");

    expect(doc.querySelector("#link5 a").textContent).toBe("no-referrer");
    expect(doc.querySelector("#link5 a").hash).toBe(
      "#dom-referrerpolicy-no-referrer"
    );
  });

  it("supports {{ Nullable? }} types and primitives", async () => {
    const body = `
      <section>
        <pre class="idl">
        [Exposed=Window]
        interface InterFace{};
        dictionary Dict{};
        </pre>
        <p id="interface">{{ InterFace? }}</p>
        <p id="dictionary">{{ Dict? }}</p>
        <p id="primitive">{{ unsigned short? }}</p>
      </section>
    `;
    const config = { xref: ["WebIDL"] };
    const doc = await makeRSDoc(makeStandardOps(config, body));

    const [interfaceDfn, dictDfn] = doc.querySelectorAll(".idl dfn");

    // {{ Interface? }}
    const interfaceAnchor = doc.querySelector("#interface a");
    expect(interfaceAnchor.textContent).toBe("InterFace?");
    expect(interfaceAnchor.hash.endsWith(interfaceDfn.id)).toBeTrue();

    const interfaceData = interfaceAnchor.dataset;
    expect(interfaceData.xrefType).toBe("_IDL_");
    expect(interfaceData.linkType).toBe("idl");
    expect(interfaceData.lt).toBe("InterFace");

    // {{ Dict? }}
    const dictAnchor = doc.querySelector("#dictionary a");
    expect(dictAnchor.textContent).toBe("Dict?");
    expect(dictAnchor.hash.endsWith(dictDfn.id)).toBeTrue();

    const dictData = dictAnchor.dataset;
    expect(dictData.xrefType).toBe("_IDL_");
    expect(dictData.linkType).toBe("idl");
    expect(dictData.lt).toBe("Dict");

    // {{ unsigned short? }}
    const primitiveAnchor = doc.querySelector("#primitive a");
    expect(primitiveAnchor.textContent).toBe("unsigned short?");
    expect(primitiveAnchor.hash).toBe("#idl-unsigned-short");

    const primitiveData = primitiveAnchor.dataset;
    expect(primitiveData.linkType).toBe("interface");
    expect(primitiveData.cite).toBe("webidl");
    expect(primitiveData.xrefType).toBe("interface");
    expect(primitiveData.lt).toBe("unsigned short");
  });

  it("doesn't link processed inline WebIDL if inside a definition or a link", async () => {
    const body = `
      <section>
        <dfn id="dfn">
          ABC
          {{ EventTarget/addEventListener(type, callback) }}
          {{ Window / event }}
          {{ ReferrerPolicy/"no-referrer" }}
          123
        </dfn>
        <a id="link" href="#dfn">A link containing an IDL reference {{Window}}</a>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const dfn = doc.getElementById("dfn");
    expect(dfn.querySelector("a")).toBeNull();
    const link = doc.getElementById("link");
    expect(link.querySelector("a")).toBeNull();

    const codeElements = dfn.querySelectorAll("code");
    expect(codeElements).toHaveSize(3);
    expect(link.querySelectorAll("code")).toHaveSize(1);

    const [eventListen, event, noRef] = codeElements;
    expect(eventListen.textContent).toBe("addEventListener(type, callback)");
    expect(event.textContent).toBe("event");
    expect(noRef.textContent).toBe(`"no-referrer"`);
  });

  it("renders escaped {{ \\IDL }} references as plain text without a link", async () => {
    const body = `
      <section>
        <p id="no-space">{{\\Window}}</p>
        <p id="with-space">{{ \\Window }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const noSpace = doc.getElementById("no-space");
    expect(noSpace.querySelector("a")).toBeNull();
    expect(noSpace.textContent.trim()).toBe("{{Window}}");
    const withSpace = doc.getElementById("with-space");
    expect(withSpace.querySelector("a")).toBeNull();
    expect(withSpace.textContent.trim()).toBe("{{ Window }}");
  });

  it("handles {{Foo.[[slot]]}} dot-notation without losing base context", async () => {
    const body = `
      <section>
        <dfn data-dfn-for="MyInterface">[[\\mySlot]]</dfn>
        <dfn>MyInterface</dfn>
        <p id="test">{{ MyInterface.[[mySlot]] }}</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const p = doc.getElementById("test");
    expect(p.textContent).toContain("MyInterface.[[mySlot]]");
    const anchors = p.querySelectorAll("a");
    expect(anchors.length).toBe(2);
    expect(anchors[0].textContent).toBe("MyInterface");
    expect(anchors[1].textContent).toBe("[[mySlot]]");
    expect(anchors[1].dataset.linkFor).toBe("MyInterface");
  });

  it("links a bare {{[[internal slot]]}} to the interface named by the nearest data-link-for", async () => {
    const body = `
      <section>
        <pre class="idl">
          [Exposed=Window] interface Foo {};
          [Exposed=Window] interface Bar {};
        </pre>
        <section data-dfn-for="Foo" data-link-for="Foo">
          <dfn id="foo-slot">[[\\internal slot]]</dfn>
          <p id="p-foo">{{ [[internal slot]] }}</p>
          <p id="p-foo-scoped">{{Foo/[[internal slot]]}}</p>
          <section data-dfn-for="Bar" data-link-for="Bar">
            <dfn id="bar-slot">[[\\internal slot]]</dfn>
            <p id="p-bar">{{[[internal slot]]}}</p>
          </section>
        </section>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const link = id => doc.querySelector(`#${id} a`);
    expect(link("p-foo").getAttribute("href")).toBe("#foo-slot");
    expect(link("p-foo-scoped").getAttribute("href")).toBe("#foo-slot");
    expect(link("p-bar").getAttribute("href")).toBe("#bar-slot");
    expect(link("p-foo").textContent).toBe("[[internal slot]]");
    expect(link("p-foo").classList).not.toContain("respec-offending-element");
    const errors = [
      ...errorFilters.filter("core/inlines")(doc),
      ...errorFilters.filter("core/link-to-dfn")(doc),
      ...errorFilters.filter("core/xref")(doc),
      ...errorFilters.filter("core/webidl")(doc),
    ];
    expect(errors).toHaveSize(0);
  });

  it("supports |text display override in [^element^]", async () => {
    const body = `
      <section>
        <p id="basic">[^ iframe|the iframe element ^]</p>
        <p id="attr">[^ iframe/allow|the allow attribute ^]</p>
      </section>
    `;
    const config = { xref: ["HTML"] };
    const doc = await makeRSDoc(makeStandardOps(config, body));

    const basic = doc.querySelector("#basic code a");
    expect(basic).toBeTruthy();
    expect(basic.textContent).toBe("the iframe element");
    expect(basic.dataset.xrefType).toBe("element");
    expect(basic.dataset.lt).toBe("iframe");

    const attr = doc.querySelector("#attr code a");
    expect(attr).toBeTruthy();
    expect(attr.textContent).toBe("the allow attribute");
    expect(attr.dataset.xrefType).toBe("element-attr");
    expect(attr.dataset.lt).toBe("allow");
  });

  it("supports !!type disambiguation in [^element^]", async () => {
    const body = `
      <section>
        <p id="explicit">[^ iframe!!element ^]</p>
        <p id="attr-explicit">[^ input/type!!element-attr ^]</p>
      </section>
    `;
    const config = { xref: ["HTML"] };
    const doc = await makeRSDoc(makeStandardOps(config, body));

    const explicit = doc.querySelector("#explicit code a");
    expect(explicit).toBeTruthy();
    expect(explicit.dataset.xrefType).toBe("element");
    expect(explicit.dataset.linkType).toBe("element");

    const attrExplicit = doc.querySelector("#attr-explicit code a");
    expect(attrExplicit).toBeTruthy();
    expect(attrExplicit.dataset.xrefType).toBe("element-attr");
    expect(attrExplicit.dataset.linkType).toBe("element-attr");
  });

  it("warns on invalid !!type in [^element^]", async () => {
    const body = `
      <section>
        <p id="test">[^ iframe!!nonsense ^]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const link = doc.querySelector("#test code a");
    expect(link).toBeTruthy();
    expect(link.dataset.xrefType).toBe("element");
    const warnings = warningFilters.filter("core/inlines")(doc);
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("!!nonsense");
  });

  it("supports combined [^ elem!!type|text ^] syntax", async () => {
    const body = `
      <section>
        <p id="test">[^ iframe!!element|the iframe element ^]</p>
      </section>
    `;
    const config = { xref: ["HTML"] };
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const link = doc.querySelector("#test code a");
    expect(link).toBeTruthy();
    expect(link.textContent).toBe("the iframe element");
    expect(link.dataset.xrefType).toBe("element");
    expect(link.dataset.lt).toBe("iframe");
  });

  it("supports |text before !!type in [^element^]", async () => {
    const body = `
      <section>
        <p id="test">[^ iframe|the iframe element!!element ^]</p>
      </section>
    `;
    const config = { xref: ["HTML"] };
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const link = doc.querySelector("#test code a");
    expect(link).toBeTruthy();
    expect(link.textContent).toBe("the iframe element");
    expect(link.dataset.xrefType).toBe("element");
    expect(link.dataset.lt).toBe("iframe");
  });

  it("renders Markdown code in the |text display override of [^element^]", async () => {
    const body = `
      <section>
        <p id="test">[^ iframe|the \`iframe\` element ^]</p>
      </section>
    `;
    const config = { xref: ["HTML"] };
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const link = doc.querySelector("#test code a");
    expect(link).toBeTruthy();
    expect(link.querySelector("code")).toBeTruthy();
    expect(link.querySelector("code")?.textContent).toBe("iframe");
    expect(link.textContent).toBe("the iframe element");
    expect(link.dataset.lt).toBe("iframe");
  });

  it("accepts the no-space form of |text, !!type and their combination in [^element^]", async () => {
    const body = `
      <section>
        <p id="text">[^iframe|the iframe element^]</p>
        <p id="type">[^input/type!!element-attr^]</p>
        <p id="both">[^iframe!!element|the iframe element^]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const text = doc.querySelector("#text code a");
    expect(text).toBeTruthy();
    expect(text.textContent).toBe("the iframe element");
    expect(text.dataset.lt).toBe("iframe");
    expect(text.dataset.xrefType).toBe("element");
    const type = doc.querySelector("#type code a");
    expect(type).toBeTruthy();
    expect(type.textContent).toBe("type");
    expect(type.dataset.xrefType).toBe("element-attr");
    const both = doc.querySelector("#both code a");
    expect(both).toBeTruthy();
    expect(both.textContent).toBe("the iframe element");
    expect(both.dataset.lt).toBe("iframe");
    expect(both.dataset.xrefType).toBe("element");
  });
});
