"use strict";

import {
  flushIframes,
  makeDefaultBody,
  makeRSDoc,
  makeStandardOps,
} from "../SpecHelper.js";

describe("Core - Title", () => {
  afterAll(flushIframes);

  const fromTitlePlugin = item => item.plugin === "core/title";

  async function build(markup) {
    return await makeRSDoc(
      makeStandardOps(null, `${markup}${makeDefaultBody()}`)
    );
  }

  it("uses id='title' for the generated heading when nothing else uses it", async () => {
    const doc = await build("");
    expect(doc.querySelector("h1.title").id).toBe("title");
    expect(doc.respec.warnings.filter(fromTitlePlugin)).toHaveSize(0);
    expect(doc.respec.errors.filter(fromTitlePlugin)).toHaveSize(0);
  });

  it("keeps the author's section at #title, gives the heading another id, and reports an error", async () => {
    const doc = await build(
      `<section id="title"><h4>title</h4><p>A vocabulary term.</p></section>`
    );

    expect(doc.querySelectorAll('[id="title"]')).toHaveSize(1);
    expect(doc.getElementById("title").localName).toBe("section");

    const h1 = doc.querySelector("h1.title");
    expect(h1.id).toBe("document-title");
    expect(doc.querySelector(".head h1.title")).toBe(h1);

    const errors = doc.respec.errors.filter(fromTitlePlugin);
    expect(errors).toHaveSize(1);
    expect(errors[0].message).toContain(
      'The id "title" is reserved by the W3C and ReSpec. Please choose another id.'
    );
    expect(doc.respec.warnings.filter(fromTitlePlugin)).toHaveSize(0);

    const href = doc.querySelector("#back-to-top a").getAttribute("href");
    expect(href).toBe("#document-title");
  });

  it("picks a free id when 'document-title' is already taken", async () => {
    const doc = await build(
      `<span id="title"></span><span id="document-title"></span>`
    );
    const h1 = doc.querySelector("h1.title");
    expect(h1.id).toBe("document-title-0");
  });

  it("generates its own heading instead of adopting a bare <h1> when another element uses id='title'", async () => {
    const doc = await build(
      `<span id="title">not the title</span><h1>My Spec Title</h1>`
    );
    const generated = doc.querySelector("h1.title");
    expect(generated.id).toBe("document-title");
    expect(generated.textContent).not.toContain("My Spec Title");
    expect(doc.getElementById("title").localName).toBe("span");
    expect(doc.respec.errors.filter(fromTitlePlugin)).toHaveSize(1);
    expect(doc.respec.warnings.filter(fromTitlePlugin)).toHaveSize(0);
  });

  it("gives an authored h1#title another id and reports an error when a section also uses id='title'", async () => {
    const doc = await build(
      `<h1 id="title">My Spec Title</h1>
       <section id="title"><h4>title</h4></section>`
    );
    const owners = [...doc.querySelectorAll('[id="title"]')].map(
      elem => elem.localName
    );
    expect(owners).toEqual(["section"]);
    const h1 = doc.querySelector("h1.title");
    expect(h1.textContent).toContain("My Spec Title");
    expect(h1.id).toBe("document-title");
    expect(doc.respec.errors.filter(fromTitlePlugin)).toHaveSize(1);
    expect(doc.respec.warnings.filter(fromTitlePlugin)).toHaveSize(0);
  });

  it("shows the collision error without escaped quote characters", async () => {
    const doc = await build(
      `<section id="title"><h4>title</h4><p>A vocabulary term.</p></section>`
    );
    doc.getElementById("respec-pill-error").click();
    await new Promise(resolve => setTimeout(resolve));

    const modal = doc.querySelector(".respec-modal");
    expect(modal).toBeTruthy();
    const text = modal.textContent;
    expect(text).not.toContain("&quot;");
    expect(text).not.toContain("&amp;");
    expect(text).toContain(
      'The id "title" is reserved by the W3C and ReSpec. Please choose another id.'
    );
    expect(text).toContain("title");
  });

  for (const config of [
    { specStatus: "CG-LIVING", cgMaturity: "draft" },
    { specStatus: "CG-SNAPSHOT" },
  ]) {
    it(`keeps the title in the header box and in the copyright for ${config.specStatus} after an id='title' collision`, async () => {
      const doc = await makeRSDoc(
        makeStandardOps(
          { ...config, group: "wicg", shortName: "title-collision" },
          `<h1 id="title">My Spec Title</h1><section id="title"><h4>title</h4></section>${makeDefaultBody()}`
        )
      );
      const heading = doc.querySelector(".box--head h1.title");
      expect(heading?.textContent ?? "").toContain("My Spec Title");
      const copyright = doc.querySelector(".box--head .copyright");
      expect(copyright?.textContent ?? "").toContain("My Spec Title");
      if (config.cgMaturity) {
        const tag = heading?.querySelector(".link--button--tag");
        expect(tag?.textContent.trim() ?? "").toBe("Draft");
      }
    });
  }
});
