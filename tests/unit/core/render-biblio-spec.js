"use strict";

import { flushIframes, makePluginDoc } from "../SpecHelper.js";

describe("Core - render-biblio (string entries)", () => {
  afterAll(flushIframes);

  it("renders a localBiblio entry that is a plain string", async () => {
    const doc = await makePluginDoc(
      [
        "/src/core/inlines.js",
        "/src/core/biblio.js",
        "/src/core/render-biblio.js",
      ],
      {
        config: { localBiblio: { SAX: "<cite>SAX</cite> description." } },
        body: `<section><p>[[SAX]]</p></section>`,
      }
    );
    const renderErrors = doc.respec.errors.filter(
      e => e.plugin === "core/render-biblio" || e instanceof TypeError
    );
    expect(renderErrors).toHaveSize(0);
    expect(doc.querySelector("#bib-sax + dd").textContent).toContain(
      "description."
    );
  });
});
