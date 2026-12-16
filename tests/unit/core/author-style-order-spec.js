"use strict";

import { flushIframes, makePluginDoc } from "../SpecHelper.js";

// Each row loads one module in a document whose author stylesheet is first in the head, then
// checks that the module's own <style> landed ahead of it, so an author rule of equal
// specificity wins. `cssPath` is the module's stylesheet, used to find its <style> by content.
// core/mdn-annotation is not listed: its <style> is only added after a network fetch.
const cases = [
  {
    module: "algorithms",
    cssPath: "algorithms.css.js",
    body: `<ol class="algorithm"><li>Assert: x</li></ol>`,
  },
  {
    module: "data-type",
    cssPath: "datatype.css.js",
    config: { highlightVars: true },
    body: `<section><var data-type="DOMString">x</var></section>`,
  },
  {
    module: "dfn-index",
    cssPath: "dfn-index.css.js",
    body: `<section id="index"></section>`,
  },
  {
    module: "highlight-vars",
    cssPath: "var.css.js",
    config: { highlightVars: true },
    body: `<section><var>x</var></section>`,
  },
  {
    module: "highlight",
    cssPath: "highlight.css.js",
    body: `<pre><code class="language-js">let x = 1;</code></pre>`,
  },
  {
    module: "ui",
    cssPath: "ui.css.js",
  },
  {
    module: "caniuse",
    cssPath: "caniuse.css.js",
    config: {
      caniuse: {
        feature: "FEATURE",
        apiURL: `${window.location.origin}/tests/data/caniuse/FEATURE.json`,
      },
    },
  },
  {
    module: "implementation-status",
    cssPath: "implementation-status.css.js",
    config: { implementationStatus: "fetch" },
  },
  {
    module: "clipboard",
    cssPath: "clipboard.css.js",
    body: `<button class="respec-button-copy-paste">x</button>`,
  },
  {
    module: "dfn-panel",
    cssPath: "dfn-panel.css.js",
    body: `<dfn>term</dfn>`,
  },
  {
    module: "examples",
    cssPath: "examples.css.js",
    body: `<pre class="example">x</pre>`,
  },
  {
    module: "issues-notes",
    cssPath: "issues-notes.css.js",
    body: `<div class="issue">x</div>`,
  },
  {
    module: "cddl",
    cssPath: "cddl.css.js",
    body: `<pre class="cddl">a = 1</pre>`,
  },
  {
    module: "diagrams",
    cssPath: "diagrams.css.js",
    body: `<script>window.pele = { render() { return { svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', width: 10 }; } };</script><figure><pre class="mermaid">graph TD; A-->B</pre><figcaption>d</figcaption></figure>`,
  },
  {
    module: "webidl",
    cssPath: "webidl.css.js",
    body: `<pre class="idl">interface Foo {};</pre>`,
  },
  {
    module: "style",
    cssPath: "respec.css.js",
  },
];

const authors = {
  "<style>": `<style class="author">.x{color:red}</style>`,
  "<link rel=stylesheet>": `<link rel="stylesheet" href="data:text/css," class="author">`,
};

const scenarios = cases.flatMap(testCase =>
  Object.entries(authors).map(([kind, author]) => ({
    ...testCase,
    kind,
    author,
  }))
);

describe("Core - ReSpec stylesheets go before author stylesheets", () => {
  afterAll(flushIframes);

  for (const { module, cssPath, config, body, kind, author } of scenarios) {
    it(`core/${module}: before an author ${kind}`, async () => {
      const { default: css } = await import(`/src/styles/${cssPath}`);
      const doc = await makePluginDoc([`/src/core/${module}.js`], {
        config,
        body,
        head: `<meta charset="UTF-8" />${author}`,
      });
      const own = [...doc.head.querySelectorAll("style")].find(
        el => el.textContent === css
      );
      expect(own).withContext(`${module}'s <style> in the head`).toBeTruthy();
      const authorEl = doc.querySelector(".author");
      expect(
        own.compareDocumentPosition(authorEl) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });
  }
});
