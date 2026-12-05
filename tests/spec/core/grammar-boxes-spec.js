"use strict";

import {
  flushIframes,
  getExportedDoc,
  makeRSDoc,
  makeStandardAomOps,
  makeStandardDiniOps,
  makeStandardOps,
} from "../SpecHelper.js";

describe("Core — Grammar Boxes", () => {
  afterAll(flushIframes);

  // [markup, text]
  const rules = {
    abnf: [`rulename = "value" / %x41-5A`, `rulename = "value" / %x41-5A`],
    ebnf: [`rule = { digit } ;`, `rule = { digit } ;`],
    bnf: [`&lt;term&gt; ::= "value"`, `<term> ::= "value"`],
  };
  const abnfRule = rules.abnf[0];

  function stubClipboard(win) {
    const copied = [];
    Object.defineProperty(win.navigator, "clipboard", {
      value: {
        writeText: text => {
          copied.push(text);
          return Promise.resolve();
        },
      },
      configurable: true,
    });
    return copied;
  }

  const hasHighlight = el => el.querySelector("span[class^='hljs-']");

  it("gives <pre class=abnf> a def box with one copy button, a self-link and a code wrapper", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, `<pre class="abnf">${abnfRule}</pre>`)
    );
    const pre = doc.querySelector("pre.abnf");
    expect(pre.classList.contains("def")).toBe(true);
    expect(pre.querySelectorAll(".respec-button-copy-paste")).toHaveSize(1);
    expect(pre.querySelector("code").textContent.trim()).toBe(abnfRule);
    expect(pre.querySelectorAll("a.self-link")).toHaveSize(1);
    expect(pre.querySelector("a.self-link").getAttribute("href")).toBe(
      `#${pre.id}`
    );
  });

  for (const [lang, [markup, text]] of Object.entries(rules)) {
    it(`boxes and highlights ${lang}: def class, header, id, self-link, code, highlight`, async () => {
      const doc = await makeRSDoc(
        makeStandardOps(null, `<pre class="${lang}">${markup}</pre>`)
      );
      const pre = doc.querySelector(`pre.${lang}`);
      expect(pre.classList.contains("def")).toBe(true);
      const link = pre.querySelector(".grammarHeader a.self-link");
      expect(link.textContent).toBe(lang.toUpperCase());
      expect(pre.id).toMatch(new RegExp(`^${lang}-block-.`));
      expect(link.getAttribute("href")).toBe(`#${pre.id}`);
      const code = pre.querySelector("code");
      expect(code.classList.contains(lang)).toBe(true);
      expect(code.textContent.trim()).toBe(text);
      expect(hasHighlight(code)).not.toBeNull();
    });
  }

  it("copies the rule text, not the header, in the live document", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, `<pre class="abnf">${abnfRule}</pre>`)
    );
    const copied = stubClipboard(doc.defaultView);
    doc.querySelector("pre.abnf .respec-button-copy-paste").click();
    expect(copied).toHaveSize(1);
    expect(copied[0].trim()).toBe(abnfRule);
  });

  it("copies the rule text, not the header, in the exported document", async () => {
    const doc = await getExportedDoc(
      await makeRSDoc(
        makeStandardOps(null, `<pre class="abnf">${abnfRule}</pre>`)
      )
    );
    const copied = stubClipboard(doc.defaultView);
    doc.querySelector("pre.abnf .respec-button-copy-paste").click();
    expect(copied).toHaveSize(1);
    expect(copied[0].trim()).toBe(abnfRule);
  });

  it("keeps the rule text once when a block has two grammar classes", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, `<pre class="abnf bnf">${abnfRule}</pre>`)
    );
    const pre = doc.querySelector("pre.abnf");
    expect(pre.querySelectorAll(".grammarHeader")).toHaveSize(1);
    expect(pre.querySelectorAll("code")).toHaveSize(1);
    expect(pre.querySelector("code").textContent.trim()).toBe(abnfRule);
    expect(pre.textContent.split(abnfRule)).toHaveSize(2);
  });

  it("does not box or copy-enable a block marked data-no-grammar", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<pre id="plain" class="abnf" data-no-grammar>${abnfRule}</pre>`
      )
    );
    const pre = doc.getElementById("plain");
    expect(pre.querySelector(".grammarHeader")).toBeNull();
    expect(pre.querySelector("button.respec-button-copy-paste")).toBeNull();
    expect(pre.classList.contains("def")).toBe(false);
  });

  it("injects the grammar CSS only when a grammar block exists", async () => {
    const hasGrammarCSS = doc =>
      [...doc.querySelectorAll("style")].some(s =>
        s.textContent.includes("grammarHeader")
      );
    const withBlock = await makeRSDoc(
      makeStandardOps(null, `<pre class="abnf">${abnfRule}</pre>`)
    );
    const withoutBlock = await makeRSDoc(
      makeStandardOps(null, `<p>No grammar blocks here.</p>`)
    );
    expect(hasGrammarCSS(withBlock)).toBe(true);
    expect(hasGrammarCSS(withoutBlock)).toBe(false);
  });

  for (const [profile, makeOps] of [
    ["aom", makeStandardAomOps],
    ["dini", makeStandardDiniOps],
  ]) {
    it(`boxes and highlights ABNF in the ${profile} profile`, async () => {
      const doc = await makeRSDoc(
        makeOps(null, `<section><pre class="abnf">${abnfRule}</pre></section>`)
      );
      const pre = doc.querySelector("pre.abnf");
      expect(pre.querySelector(".grammarHeader a.self-link").textContent).toBe(
        "ABNF"
      );
      expect(pre.classList.contains("def")).toBe(true);
      expect(pre.querySelector("a.self-link").getAttribute("href")).toBe(
        `#${pre.id}`
      );
      const code = pre.querySelector("code");
      expect(code.textContent.trim()).toBe(abnfRule);
      expect(hasHighlight(code)).not.toBeNull();
    });
  }
});
