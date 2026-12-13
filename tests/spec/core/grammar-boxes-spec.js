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

  for (const [lang, [markup, text]] of Object.entries(rules)) {
    it(`boxes and highlights ${lang}: def class, header, id, self-link, code, highlight`, async () => {
      const doc = await makeRSDoc(
        makeStandardOps(null, `<pre class="${lang}">${markup}</pre>`)
      );
      const pre = doc.querySelector(`pre.${lang}`);
      expect(pre.classList.contains("def")).toBe(true);
      const link = pre.querySelector(".grammarHeader a.self-link");
      expect(link.textContent).toBe(lang.toUpperCase());
      expect(pre.querySelectorAll(".respec-button-copy-paste")).toHaveSize(1);
      expect(pre.querySelectorAll("a.self-link")).toHaveSize(1);
      expect(pre.id).toMatch(new RegExp(`^${lang}-block-.`));
      expect(link.getAttribute("href")).toBe(`#${pre.id}`);
      const code = pre.querySelector("code");
      expect(code.classList.contains(lang)).toBe(true);
      expect(code.textContent.trim()).toBe(text);
      expect(hasHighlight(code)).not.toBeNull();
    });
  }

  for (const [kind, getDoc] of [
    ["live", doc => doc],
    ["exported", getExportedDoc],
  ]) {
    it(`copies the rule text, not the header, in the ${kind} document`, async () => {
      const doc = await getDoc(
        await makeRSDoc(
          makeStandardOps(null, `<pre class="abnf">${abnfRule}</pre>`)
        )
      );
      const copied = stubClipboard(doc.defaultView);
      doc.querySelector("pre.abnf .respec-button-copy-paste").click();
      expect(copied).toHaveSize(1);
      expect(copied[0].trim()).toBe(abnfRule);
    });
  }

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

    it(`copies the rule text, not the header, in the ${profile} profile`, async () => {
      const doc = await makeRSDoc(
        makeOps(null, `<section><pre class="abnf">${abnfRule}</pre></section>`)
      );
      expect(doc.querySelector("svg.respec-copy-sprite")).not.toBeNull();
      expect(doc.querySelector("script#respec-copy-paste")).not.toBeNull();
      const copied = stubClipboard(doc.defaultView);
      doc.querySelector("pre.abnf .respec-button-copy-paste").click();
      expect(copied).toHaveSize(1);
      expect(copied[0].trim()).toBe(abnfRule);
    });
  }

  it("reuses an existing code wrapper and keeps its id", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<pre class="abnf"><code id="keep">${abnfRule}</code></pre>`
      )
    );
    const pre = doc.querySelector("pre.abnf");
    expect(pre.querySelectorAll("code")).toHaveSize(1);
    expect(doc.getElementById("keep")).toBe(pre.querySelector("code"));
  });

  for (const [where, markup] of [
    [
      "pre.nohighlight",
      `<pre class="abnf nohighlight"><a href="https://x.test/">a</a> = <dfn id="dd">b</dfn></pre>`,
    ],
    [
      "code.nohighlight",
      `<pre class="abnf"><code class="nohighlight"><a href="https://x.test/">a</a> = <dfn id="dd">b</dfn></code></pre>`,
    ],
  ]) {
    it(`keeps authored links and definitions when highlighting is off on ${where}`, async () => {
      const doc = await makeRSDoc(makeStandardOps(null, markup));
      const pre = doc.querySelector("pre.abnf");
      expect(pre.querySelectorAll("a[href='https://x.test/']")).toHaveSize(1);
      expect(doc.getElementById("dd").localName).toBe("dfn");
      expect(hasHighlight(pre)).toBeNull();
    });
  }

  for (const [name, markup, expected] of [
    [
      "text next to a code element",
      `<pre class="abnf nohighlight">rule = <code>"a"</code></pre>`,
      'rule = "a"',
    ],
    [
      "two sibling code elements",
      `<pre class="abnf nohighlight"><code>r1 = "a"</code>\n<code>r2 = "b"</code></pre>`,
      'r1 = "a"\nr2 = "b"',
    ],
    [
      "only the later code element marked nohighlight",
      `<pre class="abnf"><code>r1 = "a"</code>\n<code class="nohighlight">r2 = "b"</code></pre>`,
      'r1 = "a"\nr2 = "b"',
    ],
  ]) {
    it(`keeps all the text with ${name}`, async () => {
      const doc = await makeRSDoc(makeStandardOps(null, markup));
      const codes = doc.querySelectorAll("pre.abnf > code");
      expect(codes).toHaveSize(1);
      expect(codes[0].textContent.trim()).toBe(expected);
      expect(hasHighlight(codes[0])).toBeNull();
    });
  }

  it("reuses a sole code element and drops the whitespace around it", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<pre class="abnf nohighlight">\n  <code id="keep">${abnfRule}</code>\n</pre>`
      )
    );
    const pre = doc.querySelector("pre.abnf");
    expect(doc.getElementById("keep").parentElement).toBe(pre);
    expect(doc.getElementById("keep").textContent).toBe(abnfRule);
  });

  it("keeps an authored class on a reused code element", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<pre class="abnf"><code class="custom">${abnfRule}</code></pre>`
      )
    );
    const code = doc.querySelector("pre.abnf > code");
    expect(code.classList.contains("custom")).toBe(true);
    expect(code.classList.contains("abnf")).toBe(true);
  });

  it("keeps a child code.nohighlight unhighlighted", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<pre class="abnf"><code class="nohighlight">${abnfRule}</code></pre>`
      )
    );
    const code = doc.querySelector("pre.abnf code");
    expect(code.classList.contains("nohighlight")).toBe(true);
    expect(hasHighlight(code)).toBeNull();
  });
});
