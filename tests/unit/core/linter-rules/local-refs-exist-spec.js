"use strict";

import { makePluginDoc } from "../../SpecHelper.js";

describe("Core Linter Rule - 'local-refs-exist'", () => {
  const modules = [`/src/core/linter-rules/local-refs-exist.js`];

  async function getWarnings(body) {
    const config = { lint: { "local-refs-exist": true } };
    const doc = await makePluginDoc(modules, { config, body });
    return doc.respec.warnings.filter(
      warning => warning.plugin === "core/linter-rules/local-refs-exist"
    );
  }

  it("returns error when a link is broken", async () => {
    const body = `
      <section id="ID">M/section>
      <a href="#ID">PASS</a>
      <a href="#ID-NOT-EXIST">FAIL</a>
      <a href="#ID-NOT-EXIST">FAIL</a>
    `;

    const warnings = await getWarnings(body);
    expect(warnings).toHaveSize(1);

    const [warning] = warnings;
    expect(warning.elements).toHaveSize(2);
    expect(warning.hint).toContain("#ID-NOT-EXIST");
    const [offendingElement] = warning.elements;
    const { hash } = new URL(offendingElement.href);
    expect(hash).toBe("#ID-NOT-EXIST");
  });

  it("names each broken link target once in the hint", async () => {
    const body = `
      <section id="ID">PASS</section>
      <a href="#ID-NOT-EXIST">FAIL</a>
      <a href="#ID-NOT-EXIST">FAIL</a>
      <a id="my-link" href="#OTHER-NOT-EXIST">FAIL</a>
    `;
    const warnings = await getWarnings(body);
    expect(warnings).toHaveSize(1);
    const [warning] = warnings;
    expect(warning.hint).toBe(
      "Please update the following link fragments: `#ID-NOT-EXIST` and `#OTHER-NOT-EXIST`."
    );
  });

  it("keeps fragments with backticks or newlines readable in the hint", async () => {
    const body = `
      <a href="#a\`b">FAIL</a>
      <a href="#c&#10;d">FAIL</a>
      <a href="#c%0Ad">FAIL</a>
      <a href="#e&#x2028;f">FAIL</a>
    `;
    const warnings = await getWarnings(body);
    expect(warnings).toHaveSize(1);
    const [warning] = warnings;
    expect(warning.hint).toBe(
      "Please update the following link fragments: ``#a`b``, `#c%0Ad`, and `#e%E2%80%A8f`."
    );
  });

  it("doesn't complain when all links are fine", async () => {
    const body = `
      <section id="ID">PASS</section>
      <a href="#ID">PASS</a>
    `;
    const warnings = await getWarnings(body);
    expect(warnings).toHaveSize(0);
  });

  it("handles unicode characters in ID", async () => {
    const body = `
      <section id="přehled">PASS</section>
      <a href="#přehled">PASS</a>
    `;
    const warnings = await getWarnings(body);
    expect(warnings).toHaveSize(0);
  });

  it("handles named anchors", async () => {
    const body = `
      <a name="NAME">PASS</a>
      <a href="#NAME">PASS</a>
      <a href="#NAME-NOT-EXIST">FAIL</a>
    `;

    const warnings = await getWarnings(body);
    expect(warnings).toHaveSize(1);

    const [warning] = warnings;
    expect(warning.elements).toHaveSize(1);
    const [offendingElement] = warning.elements;
    const { hash } = new URL(offendingElement.href);
    expect(hash).toBe("#NAME-NOT-EXIST");
  });
});
