"use strict";

import {
  flushIframes,
  getExportedDoc,
  makeRSDoc,
  makeStandardAomOps,
  makeStandardDiniOps,
  makeStandardOps,
} from "../SpecHelper.js";

describe("Core — Grammar Boxes, as the issue asks", () => {
  afterAll(flushIframes);

  const abnfRule = `rulename = "value" / %x41-5A`;
  const body = `
    <section>
      <pre class="idl">
        [Exposed=Window]
        interface Foo {};
      </pre>
      <pre class="abnf">${abnfRule}</pre>
    </section>
  `;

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

  it("gives <pre class=abnf> the same box parts as a WebIDL block", async () => {
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const idl = doc.querySelector("pre.idl");
    const abnf = doc.querySelector("pre.abnf");
    for (const pre of [idl, abnf]) {
      expect(pre.classList.contains("def"))
        .withContext(pre.className)
        .toBe(true);
      expect(pre.querySelectorAll(".respec-button-copy-paste")).toHaveSize(1);
      expect(pre.querySelector("a.self-link")).not.toBeNull();
      expect(pre.querySelector("code")).not.toBeNull();
    }
    expect(abnf.querySelector(".grammarHeader").textContent.trim()).toBe(
      "ABNF"
    );
  });

  it("highlights ABNF, EBNF and BNF", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `
        <pre class="abnf">${abnfRule}</pre>
        <pre class="ebnf">rule = "token" , rule ;</pre>
        <pre class="bnf">&lt;term&gt; ::= "value"</pre>`
      )
    );
    for (const lang of ["abnf", "ebnf", "bnf"]) {
      const code = doc.querySelector(`pre.${lang} > code`);
      expect(code).withContext(lang).not.toBeNull();
      expect(hasHighlight(code)).withContext(`${lang} spans`).not.toBeNull();
    }
  });

  it("copies the rule text, not the header, in the live document", async () => {
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const copied = stubClipboard(doc.defaultView);
    doc.querySelector("pre.abnf .respec-button-copy-paste").click();
    expect(copied).toHaveSize(1);
    expect(copied[0].trim()).toBe(abnfRule);
  });

  it("copies the rule text, not the header, in the exported document", async () => {
    const doc = await getExportedDoc(
      await makeRSDoc(makeStandardOps(null, body))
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
    expect(pre.querySelector("code.hljs")).not.toBeNull();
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
      expect(hasHighlight(pre.querySelector("code"))).not.toBeNull();
    });
  }
});
