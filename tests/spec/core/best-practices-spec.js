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

  it("does not duplicate heading when bp-summary already has one", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <section id='bp-summary'>
          <h2>Custom Heading</h2>
        </section>
      </section>
    `;
    const ops = {
      config: makeBasicConfig(),
      body,
    };
    const doc = await makeRSDoc(ops);
    const bpSummary = doc.getElementById("bp-summary");
    const headings = bpSummary.querySelectorAll("h1, h2, h3, h4, h5, h6");
    expect(headings).toHaveSize(1);
    expect(headings[0].textContent).toContain("Custom Heading");

    const listItems = bpSummary.querySelectorAll("ul li");
    expect(listItems).toHaveSize(1);
    expect(listItems[0].textContent.trim()).toBe("Best Practice 1: BP1");
  });

  const headingSelector = "h1, h2, h3, h4, h5, h6";
  const isBefore = (first, second) =>
    !!(
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    );

  it("puts the generated heading before existing content", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <section id='bp-summary'>
          <p>Intro</p>
        </section>
      </section>
    `;
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const bpSummary = doc.getElementById("bp-summary");
    const headings = bpSummary.querySelectorAll(headingSelector);
    expect(headings).toHaveSize(1);
    expect(headings[0].textContent).toContain("Best Practices Summary");
    const paragraph = bpSummary.querySelector("p");
    const list = bpSummary.querySelector("ul");
    expect(isBefore(headings[0], paragraph)).toBeTrue();
    expect(isBefore(paragraph, list)).toBeTrue();
    expect(list.querySelectorAll("li")).toHaveSize(1);
  });

  it("keeps an authored heading first, then its content, then the list", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <div><p class='practicelab'>BP1</p></div>
        <section id='bp-summary'>
          <h2>Summary of practices</h2>
          <p>First paragraph</p>
          <p>Second paragraph</p>
        </section>
      </section>
    `;
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const bpSummary = doc.getElementById("bp-summary");
    const headings = bpSummary.querySelectorAll(headingSelector);
    expect(headings).toHaveSize(1);
    expect(headings[0].textContent).toContain("Summary of practices");
    const [first, second] = bpSummary.querySelectorAll("p");
    const list = bpSummary.querySelector("ul");
    expect(isBefore(headings[0], first)).toBeTrue();
    expect(isBefore(first, second)).toBeTrue();
    expect(isBefore(second, list)).toBeTrue();
    expect(list.querySelectorAll("li")).toHaveSize(1);
  });

  it("does not trigger no-headingless-sections for a summary with content", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <section id='bp-summary'>
          <p>Intro</p>
        </section>
      </section>
    `;
    const config = { lint: { "no-headingless-sections": true } };
    const doc = await makeRSDoc(makeStandardOps(config, body));
    const warnings = warningFilters.filter(
      "core/linter-rules/no-headingless-sections"
    )(doc);
    const offenders = warnings.flatMap(warning => warning.elements);
    expect(offenders.map(element => element.id)).not.toContain("bp-summary");
  });

  it("ignores headings of nested sections when deciding to add a heading", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <section id='bp-summary'>
          <p>Intro</p>
          <section><h3>Nested</h3></section>
        </section>
      </section>
    `;
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const bpSummary = doc.getElementById("bp-summary");
    const generated = [...bpSummary.querySelectorAll(headingSelector)].find(
      heading => heading.textContent.includes("Best Practices Summary")
    );
    expect(generated).toBeTruthy();
    const paragraph = bpSummary.querySelector("p");
    expect(isBefore(generated, paragraph)).toBeTrue();
  });

  it("keeps an authored h1 and adds no generated heading", async () => {
    const body = `
      <section id="bps">
        <h2>Section</h2>
        <span class='practicelab'>BP1</span>
        <section id='bp-summary'>
          <h1>Authored h1</h1>
        </section>
      </section>
    `;
    const doc = await makeRSDoc({ config: makeBasicConfig(), body });
    const bpSummary = doc.getElementById("bp-summary");
    const headings = bpSummary.querySelectorAll(headingSelector);
    expect(headings).toHaveSize(1);
    expect(headings[0].textContent).toContain("Authored h1");
    expect(bpSummary.textContent).not.toContain("Best Practices Summary");
  });
});
