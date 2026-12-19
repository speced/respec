import { flushIframes, makeRSDoc, makeStandardOps } from "../SpecHelper.js";

// Every check reads logical properties (margin-inline-start, ...), so one
// assertion holds for both directions: it fails when the stylesheet still
// pins a side with a physical property.
const body = `
<section id="abstract"><h2>Abstract</h2><p>abstract</p></section>
<section id="sotd"><p>sotd</p></section>
<section id="toc"></section>
<section id="s1"><h2>Heading two</h2>
<h3 id="h3">Heading three</h3>
<p>Text with <dfn data-export id="d1">many</dfn> and [=many=] and [=many=].</p>
<div class="warning" id="w1" title="Careful"><p>body</p></div>
<ol class="algorithm"><li>Assert: x</li></ol>
<div class="assert" id="a1">assert body</div>
<aside class="example" id="ex1" title="Ex"><pre>code</pre><div class="example" id="ex2" style="border-style: solid">nested</div></aside>
<pre class="idl" id="idl1">interface Foo { undefined bar(); };</pre>
<pre class="cddl" id="cddl1">attire = "bow tie" / "necktie"</pre>
<input class="task-list-item-checkbox" id="task" type="checkbox">
<div id="box" style="width: 400px"><iframe class="respec-iframe"></iframe><a href="#x" id="boxlink">link</a></div>
<p id="metadata-tests" data-tests="test0.html,test1.html">tests</p>
<figure><pre class="mermaid">flowchart TD
  A[Start] --> B[End]</pre><figcaption>Caption</figcaption></figure>
</section>
`;

const origin = window.location.origin;

async function makeDirDoc(dir, config = {}, src, docBody = body) {
  const ops = makeStandardOps(
    {
      editors: [{ name: "Person Name", w3cid: "12345" }],
      edDraftURI: "https://example.com/draft/",
      testSuiteURI: "https://wpt.fyi/respec/",
      caniuse: {
        feature: "FEATURE",
        apiURL: `${origin}/tests/data/caniuse/FEATURE.json`,
      },
      implementationStatus: {
        feature: "test-feature",
        apiURL: `${origin}/tests/data/baseline/data.json`,
      },
      ...config,
    },
    docBody
  );
  ops.htmlAttrs = { dir, lang: dir === "rtl" ? "ar" : "en" };
  const doc = await makeRSDoc(
    ops,
    src,
    "display: block; width: 700px; height: 900px"
  );
  // Measure ReSpec's own stylesheets alone: the remote W3C stylesheet loads or not by network luck.
  doc.querySelectorAll("link[rel=stylesheet]").forEach(link => link.remove());
  return doc;
}

describe("Core - right-to-left documents", () => {
  afterAll(flushIframes);
  const docs = {};
  const mdnDocs = {};

  beforeAll(async () => {
    for (const dir of ["ltr", "rtl"]) {
      docs[dir] = await makeDirDoc(dir);
      mdnDocs[dir] = await makeDirDoc(
        dir,
        {
          mdn: { baseJsonPath: `${origin}/tests/data/mdn-annotation/` },
          shortName: "payment-request",
        },
        "spec/core/mdn-annotation.html"
      );
    }
  }, 120000);

  function eachDir(name, check) {
    for (const dir of ["ltr", "rtl"]) {
      it(`${name} (${dir})`, () => check(docs[dir], dir));
    }
  }

  const style = (doc, selector, pseudo) => {
    const el = doc.querySelector(selector);
    expect(el).withContext(selector).toBeTruthy();
    return doc.defaultView.getComputedStyle(el, pseudo);
  };
  const px = value => parseFloat(value);

  describe("algorithms.css.js", () => {
    eachDir("draws the assertion bar on the inline-start side", doc => {
      const s = style(doc, ".assert");
      expect(px(s.borderInlineStartWidth)).toBeGreaterThan(0);
      expect(px(s.borderInlineEndWidth)).toBe(0);
    });
  });

  describe("cddl.css.js", () => {
    eachDir("pulls the header out and indents the link from the start", doc => {
      const header = style(doc, ".cddlHeader");
      expect(px(header.marginInlineStart)).toBeLessThan(0);
      expect(px(header.marginInlineEnd)).toBe(0);
      const link = style(doc, ".cddlHeader a.self-link");
      expect(px(link.marginInlineStart)).toBeGreaterThan(0);
      expect(px(link.marginInlineEnd)).toBe(0);
    });
  });

  describe("webidl.css.js", () => {
    eachDir("pulls the header out and indents the link from the start", doc => {
      const header = style(doc, ".idlHeader");
      expect(px(header.marginInlineStart)).toBeLessThan(0);
      expect(px(header.marginInlineEnd)).toBe(0);
      const link = style(doc, ".idlHeader a.self-link");
      expect(px(link.marginInlineStart)).toBeGreaterThan(0);
      expect(px(link.marginInlineEnd)).toBe(0);
    });
  });

  describe("clipboard.css.js", () => {
    eachDir(
      "places the copy button from the start edge and rounds the end corner",
      doc => {
        const s = style(doc, "#idl1 .respec-button-copy-paste");
        expect(s.insetInlineStart).toBe("127px");
        expect(s.borderInlineStartWidth).toBe("0px");
        expect(s.borderInlineEndWidth).toBe("1px");
        expect(s.borderEndEndRadius).toBe("3px");
        expect(s.borderStartEndRadius).toBe("0px");
        expect(s.borderStartStartRadius).toBe("0px");
        expect(s.borderEndStartRadius).toBe("0px");
      }
    );
  });

  describe("caniuse.css.js", () => {
    eachDir("spaces the version number from the start", doc => {
      const s = style(doc, ".caniuse-cell span.browser-version");
      expect(px(s.marginInlineStart)).toBeGreaterThan(0);
      expect(px(s.marginInlineEnd)).toBe(0);
    });
  });

  describe("implementation-status.css.js", () => {
    eachDir("pulls the support icon toward the start", doc => {
      const s = style(doc, ".baseline-support-icon");
      expect(px(s.marginInlineStart)).toBe(-4);
      expect(px(s.marginInlineEnd)).toBe(0);
    });
  });

  describe("dfn-panel.css.js", () => {
    eachDir(
      "pushes the markers to the end and indents lists from the start",
      doc => {
        const panel = ".dfn-panel";
        expect(style(doc, `${panel} a.self-link`).marginInlineEnd).toBe("auto");
        const marker = style(doc, `${panel} .marker`);
        expect(px(marker.marginInlineStart)).toBeGreaterThan(0);
        expect(px(marker.marginInlineEnd)).toBe(0);
        const item = style(doc, `${panel} li`);
        expect(px(item.marginInlineStart)).toBeGreaterThan(0);
        expect(px(item.marginInlineEnd)).toBe(0);
      }
    );

    eachDir("docks the panel against the inline-start edge", doc => {
      const panel = doc.querySelector(".dfn-panel");
      panel.classList.add("docked");
      const { insetInlineStart, fontSize } =
        doc.defaultView.getComputedStyle(panel);
      expect(px(insetInlineStart)).toBeCloseTo(px(fontSize) * 0.5, 1);
    });
  });

  describe("issues-notes.css.js", () => {
    eachDir("floats the warning icon to the start of the title", (doc, dir) => {
      const title = doc.querySelector("#w1 .warning-title");
      const range = doc.createRange();
      range.selectNodeContents(title);
      const text = range.getBoundingClientRect();
      const box = title.getBoundingClientRect();
      const gap = dir === "rtl" ? box.right - text.right : text.left - box.left;
      // The icon sits between the box edge and the text, so the gap is the icon width.
      expect(gap).toBeGreaterThan(8);
    });

    eachDir("hangs the task checkbox into the start margin", doc => {
      const s = style(doc, "#task");
      expect(px(s.marginInlineStart)).toBeLessThan(0);
      expect(px(s.marginInlineEnd)).toBeGreaterThan(0);
    });
  });

  describe("examples.css.js", () => {
    eachDir("thins the nested example bar on the physical left side", doc => {
      const s = style(doc, "#ex2");
      expect(px(s.borderLeftWidth))
        .withContext("borderLeftWidth")
        .toBeLessThan(2);
      expect(px(s.borderRightWidth))
        .withContext("borderRightWidth")
        .toBeGreaterThan(2);
    });

    it("gives the nested example bar the same physical left width in rtl as in ltr", () => {
      const rtlLeft = px(style(docs.rtl, "#ex2").borderLeftWidth);
      const ltrLeft = px(style(docs.ltr, "#ex2").borderLeftWidth);
      expect(rtlLeft).withContext("rtl borderLeftWidth").toBe(ltrLeft);
    });
  });

  describe("mdn-annotation.css.js", () => {
    for (const dir of ["ltr", "rtl"]) {
      it(`pins the box to the end and aligns its text to the end (${dir})`, () => {
        const doc = mdnDocs[dir];
        const box = style(doc, ".mdn");
        expect(px(box.insetInlineEnd)).toBeCloseTo(3.6, 1);
        expect(box.insetInlineStart).not.toBe("3.6px");
        const summary = style(doc, ".mdn summary");
        expect(summary.textAlign).toBe("end");
        expect(px(summary.marginInlineEnd)).toBeLessThan(0);
        expect(px(summary.marginInlineStart)).toBe(0);
        expect(style(doc, ".mdn td:nth-child(2)").textAlign).toBe("end");
      });
    }
  });

  describe("respec.css.js", () => {
    eachDir("indents the test list from the start", doc => {
      const details = style(doc, "details.respec-tests-details");
      expect(px(details.marginInlineStart)).toBeGreaterThan(0);
      expect(px(details.marginInlineEnd)).toBe(0);
      const summary = doc.querySelector(
        "details.respec-tests-details > summary"
      );
      summary.parentElement.open = true;
      const s = doc.defaultView.getComputedStyle(summary);
      expect(px(s.paddingInlineEnd)).toBe(32);
      expect(px(s.paddingInlineStart)).toBeGreaterThan(0);
    });

    eachDir("shifts a heading and its permalink toward the start", doc => {
      expect(px(style(doc, "#h3").insetInlineStart)).toBeLessThan(0);
      expect(px(style(doc, "#h3 + a.self-link").insetInlineStart)).toBeLessThan(
        0
      );
    });
  });

  describe("ui.css.js", () => {
    eachDir("floats the xref link to the end of its box", (doc, dir) => {
      const box = doc.getElementById("box").getBoundingClientRect();
      const link = doc.getElementById("boxlink").getBoundingClientRect();
      const endGap =
        dir === "rtl" ? link.left - box.left : box.right - link.right;
      const startGap =
        dir === "rtl" ? box.right - link.right : link.left - box.left;
      expect(endGap).toBeLessThan(10);
      expect(startGap).toBeGreaterThan(50);
    });
  });

  describe("diagrams.css.js", () => {
    function card(doc, ...classes) {
      const el = doc.querySelector(".diagram-container");
      expect(el).withContext(".diagram-container").toBeTruthy();
      el.classList.remove(
        "diagram-container--error",
        "diagram-container--flipped"
      );
      // The header animates `left`, so a read right after the class change sees the start value.
      el.querySelector(".diagramHeader").style.transition = "none";
      el.classList.add(...classes);
      return el;
    }

    eachDir("puts the error card bar on the start side", doc => {
      const el = card(doc, "diagram-container--error");
      const s = doc.defaultView.getComputedStyle(el);
      expect(px(s.borderInlineStartWidth)).toBe(8);
      expect(px(s.borderInlineEndWidth)).toBeLessThan(8);
    });

    eachDir(
      "insets the source header from the start and rounds its end corner",
      doc => {
        const el = card(doc, "diagram-container--flipped");
        const s = doc.defaultView.getComputedStyle(
          el.querySelector(".diagramHeader")
        );
        expect(s.insetInlineStart).toBe("7px");
        expect(s.insetInlineEnd).toBe("0px");
        expect(s.borderStartEndRadius).toBe("3px");
        expect(px(s.paddingInlineStart)).toBeGreaterThan(
          px(s.paddingInlineEnd)
        );
      }
    );

    eachDir("draws the source stripe on the start side", (doc, dir) => {
      const el = card(doc, "diagram-container--flipped");
      const s = doc.defaultView.getComputedStyle(el, "::before");
      expect(s.backgroundPosition).toMatch(
        dir === "rtl" ? /^(100%|right)/ : /^(0%|left)/
      );
    });
  });

  describe("header links", () => {
    eachDir(
      "keeps the trailing slash of a URL at the end of the link text",
      (doc, dir) => {
        const link = doc.querySelector(
          '.head a[href="https://example.com/draft/"]'
        );
        expect(link).toBeTruthy();
        const text = link.firstChild;
        const first = doc.createRange();
        first.setStart(text, 0);
        first.setEnd(text, 1);
        const last = doc.createRange();
        last.setStart(text, text.length - 1);
        last.setEnd(text, text.length);
        expect(last.getBoundingClientRect().left)
          .withContext(dir)
          .toBeGreaterThan(first.getBoundingClientRect().left);
      }
    );
  });

  it("sets computed direction of pre.idl, pre.cddl, and plain pre to ltr in a dir=rtl document", () => {
    for (const selector of ["pre.idl", "pre.cddl", "#ex1 pre"]) {
      expect(style(docs.rtl, selector).direction)
        .withContext(selector)
        .toBe("ltr");
    }
  });

  it("keeps computed direction of pre.idl, pre.cddl, and plain pre as ltr in a dir=ltr document", () => {
    for (const selector of ["pre.idl", "pre.cddl", "#ex1 pre"]) {
      expect(style(docs.ltr, selector).direction)
        .withContext(selector)
        .toBe("ltr");
    }
  });

  it("lets an earlier author rule `pre { direction: rtl }` override :where(pre) so pre direction is rtl", async () => {
    const doc = await makeDirDoc("rtl");
    const authorStyle = doc.createElement("style");
    authorStyle.textContent = "pre { direction: rtl; }";
    doc.head.prepend(authorStyle);
    for (const selector of ["pre.idl", "pre.cddl", "#ex1 pre"]) {
      expect(style(doc, selector).direction).withContext(selector).toBe("rtl");
    }
  });

  describe("pre direction with an explicit dir attribute", () => {
    const presMarkup = `
<pre id="pre-rtl" dir="rtl">مرحبا بالعالم</pre>
<pre id="pre-auto" dir="auto">مرحبا بالعالم</pre>
<pre id="pre-plain">code</pre>
<pre id="pre-empty" dir="">code</pre>
<pre id="pre-invalid" dir="invalid">code</pre>
<pre id="pre-upper" dir="RTL">مرحبا بالعالم</pre>
`;
    let presDoc;
    let presLtrDoc;

    beforeAll(async () => {
      presDoc = await makeDirDoc("rtl", {}, undefined, body + presMarkup);
      presLtrDoc = await makeDirDoc(
        "ltr",
        {},
        undefined,
        `${body}<pre id="pre-rtl-in-ltr" dir="rtl">مرحبا بالعالم</pre>`
      );
    }, 120000);

    it("keeps an explicit pre dir=rtl as rtl in a dir=rtl document", () => {
      expect(style(presDoc, "#pre-rtl").direction).toBe("rtl");
    });

    it("lets a pre dir=auto take rtl from its Arabic text in a dir=rtl document", () => {
      expect(style(presDoc, "#pre-auto").direction).toBe("rtl");
    });

    it("keeps a pre with no dir attribute ltr in a dir=rtl document", () => {
      expect(style(presDoc, "#pre-plain").direction).toBe("ltr");
    });

    it("keeps a pre with an empty or invalid dir value ltr in a dir=rtl document", () => {
      expect(style(presDoc, "#pre-empty").direction)
        .withContext('dir=""')
        .toBe("ltr");
      expect(style(presDoc, "#pre-invalid").direction)
        .withContext('dir="invalid"')
        .toBe("ltr");
    });

    it("keeps a pre with dir=RTL in uppercase as rtl in a dir=rtl document", () => {
      expect(style(presDoc, "#pre-upper").direction).toBe("rtl");
    });

    it("keeps a pre with dir=rtl as rtl inside a dir=ltr document", () => {
      expect(style(presLtrDoc, "#pre-rtl-in-ltr").direction).toBe("rtl");
    });
  });

  it("keeps paragraph text direction as rtl in a dir=rtl document", () => {
    expect(style(docs.rtl, "#s1 p").direction).toBe("rtl");
    expect(style(docs.rtl, "#abstract p").direction).toBe("rtl");
  });
});
