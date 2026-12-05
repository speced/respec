"use strict";

import {
  flushIframes,
  makeDefaultBody,
  makeRSDoc,
  makeStandardOps,
} from "../SpecHelper.js";

describe("Core — Title", () => {
  afterAll(flushIframes);

  it("uses id='document-title' when another element already uses id='title'", async () => {
    const body = `
      <span id="title">not the title</span>
      <h1>My Spec Title</h1>
      ${makeDefaultBody()}
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    // The h1 should fall back to id="document-title"
    const h1 = doc.querySelector("h1.title");
    expect(h1).toBeTruthy();
    expect(h1.id).toBe("document-title");

    // The original id="title" element should still exist
    const original = doc.getElementById("title");
    expect(original).toBeTruthy();
    expect(original.localName).toBe("span");

    // An error should have been shown
    const errors = doc.respec.errors.filter(err => err.plugin === "core/title");
    expect(errors).toHaveSize(1);
    expect(errors[0].message).toContain('id="title"');
  });

  it("uses id='title' normally when there is no collision", async () => {
    const body = `
      <h1 id="title">My Spec Title</h1>
      ${makeDefaultBody()}
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    const h1 = doc.querySelector("h1#title");
    expect(h1).toBeTruthy();
    expect(h1.id).toBe("title");

    const errors = doc.respec.errors.filter(err => err.plugin === "core/title");
    expect(errors).toHaveSize(0);
  });

  // Markup from https://github.com/speced/respec/issues/4712: the author's own
  // vocabulary section uses id="title" and no <h1> is written.
  const reporterBody = `
    <section id="title"><h4>title</h4><p>A vocabulary term.</p></section>
    ${makeDefaultBody()}
  `;

  function titleDiagnostics(doc) {
    return [...doc.respec.errors, ...doc.respec.warnings].filter(
      item => item.plugin === "core/title"
    );
  }

  it("keeps the author's section reachable at #title and reports the clash", async () => {
    const doc = await makeRSDoc(makeStandardOps(null, reporterBody));

    expect(doc.querySelectorAll('[id="title"]')).toHaveSize(1);
    expect(doc.getElementById("title").localName).toBe("section");

    const h1 = doc.querySelector("h1.title");
    expect(h1).toBeTruthy();
    expect(h1.id).not.toBe("title");
    expect(h1.textContent.trim()).not.toBe("");

    expect(titleDiagnostics(doc)).toHaveSize(1);
  });

  it("points back-to-top at the generated heading, not the author's section", async () => {
    const doc = await makeRSDoc(makeStandardOps(null, reporterBody));

    const href = doc.querySelector("#back-to-top a").getAttribute("href");
    const h1 = doc.querySelector("h1.title");
    expect(href).toBe(`#${h1.id}`);
    expect(doc.getElementById(href.slice(1))).toBe(h1);
  });

  it("keeps both ids and reports the clash when the author writes h1#title and a section with id='title'", async () => {
    const body = `
      <h1 id="title">My Spec Title</h1>
      <section id="title"><h4>title</h4></section>
      ${makeDefaultBody()}
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));

    expect(doc.querySelectorAll('[id="title"]')).toHaveSize(2);
    expect(titleDiagnostics(doc)).toHaveSize(1);
  });
});
