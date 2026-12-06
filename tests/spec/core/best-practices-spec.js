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
