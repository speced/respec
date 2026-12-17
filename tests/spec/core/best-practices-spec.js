"use strict";

import {
  flushIframes,
  makeBasicConfig,
  makeRSDoc,
  makeStandardOps,
  warningFilters,
} from "../SpecHelper.js";

describe("Core — Best Practices", () => {
  afterAll(flushIframes);

  it("processes inline best practices", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <span class='practicelab'>BP2</span>
      </section>
    `;
    const ops = {
      config: makeBasicConfig(),
      body,
    };
    const doc = await makeRSDoc(ops);
    const [bp1, bp2] = doc.querySelectorAll("span.practicelab");
    expect(bp1.classList).toContain("advisement");
    expect(bp2.textContent).toBe("BP2");
  });

  it("processes boxed best practices", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <div>
          <p class='practicelab'>BP1</p>
        </div>
        <section id='bp-summary'>
        </section>
      </section>
    `;
    const ops = {
      config: makeBasicConfig(),
      body,
    };
    const doc = await makeRSDoc(ops);
    const selfLink = doc.querySelector(".advisement .self-link");
    expect(selfLink.getAttribute("href")).toBe("#bp-bp1");
    expect(selfLink.textContent).toBe("Best Practice 1");
  });

  it("falls back to the built-in summary heading when data-label is blank", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <section id='bp-summary' data-label=" ">
        </section>
      </section>
    `;
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const heading = doc.querySelector("#bp-summary h3");
    expect(heading.textContent).toContain("Best Practices Summary");
  });

  it("generates a summary when bp-summary is present", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <span class='practicelab'>BP2</span>
        <div>
          <p><span class='practicelab'>BP3 <dfn id="fail"><code>some code</code></dfn></span></p>
        </div>
        <section id='bp-summary'>
        </section>
      </section>
    `;
    const ops = {
      config: makeBasicConfig(),
      body,
    };
    const doc = await makeRSDoc(ops);
    const bps = doc.getElementById("bp-summary");
    expect(bps).toBeTruthy();

    const listItems = bps.querySelectorAll("li");
    expect(listItems[0].textContent.trim()).toBe("Best Practice 1: BP1");
    expect(listItems[1].textContent.trim()).toBe("Best Practice 2: BP2");
    expect(listItems[2].textContent.trim()).toBe(
      "Best Practice 3: BP3 some code"
    );
    expect(listItems[2].querySelector("code").textContent).toBe("some code");

    // safe copy
    expect(listItems[2].querySelector("[id]")).toBeFalsy();
    expect(listItems[2].querySelector("span")).toBeTruthy();
    expect(bps.querySelector("h3").textContent).toContain(
      "Best Practices Summary"
    );
    expect(bps.querySelectorAll("ul li")).toHaveSize(3);
  });

  it("uses custom labels from data-label attribute", async () => {
    const body = `
      <section id="principles">
        <h2>Section</h2>
        <span class='practicelab' data-label="Principle ">P1</span>
        <div>
          <p class='practicelab' data-label="Principle">P2</p>
        </div>
        <section id='bp-summary' data-label="Principles Summary">
        </section>
      </section>
    `;
    const ops = {
      config: makeBasicConfig(),
      body,
    };
    const doc = await makeRSDoc(ops);
    const summary = doc.getElementById("bp-summary");
    expect(summary).toBeTruthy();
    const listItems = summary.querySelectorAll("li");
    expect(listItems[0].textContent.trim()).toBe("Principle 1: P1");
    expect(listItems[1].textContent.trim()).toBe("Principle 2: P2");
    const heading = summary.querySelector("h3");
    expect(heading.textContent).toContain("Principles Summary");

    const selfLink = doc.querySelector(".advisement .self-link");
    expect(selfLink.textContent).toBe("Principle 2");
  });

  it("sets lang attribute on bdi only for built-in localized labels", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <div>
          <p class='practicelab'>BP1</p>
        </div>
        <div>
          <p class='practicelab' data-label="Principle">P2</p>
        </div>
        <div>
          <p class='practicelab' data-label=" ">P3</p>
        </div>
      </section>
    `;
    const ops = {
      config: makeBasicConfig(),
      body,
    };
    const doc = await makeRSDoc(ops);
    const [builtIn, custom, blank] = doc.querySelectorAll(
      ".advisement .self-link bdi"
    );
    expect(builtIn.lang).toBe("en");
    expect(custom.hasAttribute("lang")).toBeFalse();
    // A blank label counts as no label: built-in text, second built-in number.
    expect(blank.lang).toBe("en");
    expect(blank.textContent).toBe("Best Practice 2");
  });

  it("marks the label with the translation language for a regional tag", async () => {
    const ops = {
      config: makeBasicConfig(),
      htmlAttrs: { lang: "fr-FR" },
      body: `<section id="bps"><h2>Section</h2><div><p class="practicelab">BP1</p></div></section>`,
    };
    const doc = await makeRSDoc(ops);
    const bdi = doc.querySelector(".advisement .self-link bdi");
    expect(bdi.textContent).toBe("Bonne pratique 1");
    expect(bdi.lang).toBe("fr");
  });
  describe("several kinds of practice", () => {
    const mixed = `
      <section id="bps">
        <h2>Section</h2>
        <div><p class='practicelab' data-label="Principle">P1</p></div>
        <div><p class='practicelab'>B1</p></div>
        <span class='practicelab' data-label="Principle">P2</span>
        <div><p class='practicelab'>B2</p></div>
        <section id='bp-summary' data-label="All">
        </section>
      </section>
    `;

    it("numbers each label separately", async () => {
      const doc = await makeRSDoc({ config: makeBasicConfig(), body: mixed });
      const items = [...doc.querySelectorAll("#bp-summary li")];
      expect(items.map(li => li.textContent.trim())).toEqual([
        "Principle 1: P1",
        "Best Practice 1: B1",
        "Principle 2: P2",
        "Best Practice 2: B2",
      ]);
    });

    it("gives a summary only the practices of its data-for label", async () => {
      const body = `
        <section id="bps">
          <h2>Section</h2>
          <div><p class='practicelab' data-label="Principle">P1</p></div>
          <div><p class='practicelab'>B1</p></div>
          <div><p class='practicelab' data-label="Principle">P2</p></div>
          <section id='principles' class='bp-summary' data-for="Principle" data-label="Principles Summary"></section>
          <section id='practices' class='bp-summary' data-for="Best Practice"></section>
        </section>
      `;
      const doc = await makeRSDoc({ config: makeBasicConfig(), body });
      const principles = doc.getElementById("principles");
      const practices = doc.getElementById("practices");
      expect(principles.querySelector("h3").textContent).toContain(
        "Principles Summary"
      );
      expect(
        [...principles.querySelectorAll("li")].map(li => li.textContent.trim())
      ).toEqual(["Principle 1: P1", "Principle 2: P2"]);
      expect(practices.querySelector("h3").textContent).toContain(
        "Best Practices Summary"
      );
      expect(
        [...practices.querySelectorAll("li")].map(li => li.textContent.trim())
      ).toEqual(["Best Practice 1: B1"]);
    });

    it("removes a data-for summary that matches no practice", async () => {
      const body = `
        <section id="bps">
          <h2>Section</h2>
          <div><p class='practicelab'>B1</p></div>
          <section id='none' class='bp-summary' data-for="Principle"></section>
          <section id='bp-summary'></section>
        </section>
      `;
      const doc = await makeRSDoc({ config: makeBasicConfig(), body });
      expect(doc.getElementById("none")).toBeNull();
      expect(doc.querySelectorAll("#bp-summary li")).toHaveSize(1);
    });
  });

  it("trims leading whitespace from data-label so matching practices share a counter and label in a data-for summary", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <div><p class='practicelab' data-label="Principle">P1</p></div>
        <div><p class='practicelab' data-label=" Principle">P2</p></div>
        <section id='bp-summary' data-for="Principle"></section>
      </section>
    `;
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const markers = [...doc.querySelectorAll("#bp-summary .marker")];
    expect(markers.map(m => m.textContent)).toEqual([
      "Principle 1",
      "Principle 2",
    ]);
  });

  it("shows a summary heading with no leading whitespace when data-label has leading whitespace", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
      </section>
      <section id='bp-summary' class='introductory' data-label="  Principles Summary">
      </section>
    `;
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const heading = doc.querySelector(
      "#bp-summary h1, #bp-summary h2, #bp-summary h3"
    );
    expect(heading.textContent).toBe("Principles Summary");
  });

  const headingSelector = "h1, h2, h3, h4, h5, h6";
  const outlineSelector = `${headingSelector}, p, ul`;
  const outline = section =>
    [...section.querySelectorAll(outlineSelector)].map(element =>
      element.localName === "ul" ? "ul" : element.textContent.trim()
    );
  const bpSummaryBody = summaryContent => `
    <section id="bps">
      <h2>Section</h2>
      <span class='practicelab'>BP1</span>
      <section id='bp-summary'>${summaryContent}</section>
    </section>
  `;

  it("does not duplicate heading when bp-summary already has one", async () => {
    const body = bpSummaryBody(`
      <h2>Summary of practices</h2>
      <p>First paragraph</p>
      <p>Second paragraph</p>
    `);
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const bpSummary = doc.getElementById("bp-summary");
    expect(bpSummary.querySelectorAll(headingSelector)).toHaveSize(1);
    const [heading, ...rest] = outline(bpSummary);
    expect(heading).toContain("Summary of practices");
    expect(rest).toEqual(["First paragraph", "Second paragraph", "ul"]);
    expect(bpSummary.querySelector("ul li").textContent.trim()).toBe(
      "Best Practice 1: BP1"
    );
  });

  it("adds one generated heading before existing content when there is none", async () => {
    const body = bpSummaryBody("<p>Intro</p>");
    const config = { lint: { "no-headingless-sections": true } };
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const bpSummary = doc.getElementById("bp-summary");
    expect(bpSummary.querySelectorAll(headingSelector)).toHaveSize(1);
    const [heading, ...rest] = outline(bpSummary);
    expect(heading).toContain("Best Practices Summary");
    expect(rest).toEqual(["Intro", "ul"]);

    const warnings = warningFilters.filter(
      "core/linter-rules/no-headingless-sections"
    )(doc);
    const offenders = warnings.flatMap(warning => warning.elements);
    expect(offenders.map(element => element.id)).not.toContain("bp-summary");
  });

  it("ignores headings of nested sections when deciding to add a heading", async () => {
    const body = bpSummaryBody(`
      <p>Intro</p>
      <section><h3>Nested</h3></section>
    `);
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const bpSummary = doc.getElementById("bp-summary");
    const [first, second] = outline(bpSummary);
    expect(first).toContain("Best Practices Summary");
    expect(second).toBe("Intro");
  });

  it("keeps an authored h1 and adds no generated heading", async () => {
    const body = bpSummaryBody("<h1>Authored h1</h1>");
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const bpSummary = doc.getElementById("bp-summary");
    const [heading, ...rest] = outline(bpSummary);
    expect(heading).toContain("Authored h1");
    expect(rest).toEqual(["ul"]);
  });
});
