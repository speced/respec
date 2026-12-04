"use strict";

import {
  errorFilters,
  flushIframes,
  getExportedDoc,
  makeBasicConfig,
  makeDefaultBody,
  makeRSDoc,
  makeStandardOps,
  warningFilters,
} from "../SpecHelper.js";

const flowchart = `flowchart TD\n  A[Start] --> B[End]`;
const sequence = `sequenceDiagram\n  Alice->>Bob: Hi\n  Bob-->>Alice: Hello`;
const classDiag = `classDiagram\n  class Animal {\n    +String name\n  }\n  class Dog\n  Animal <|-- Dog`;
const state = `stateDiagram-v2\n  [*] --> Idle\n  Idle --> Busy\n  Busy --> [*]`;
const pie = `pie title Pets\n  "Dogs" : 386\n  "Cats" : 85`;

function wrap(text, attrs = {}) {
  const figAttrs = attrs.figId ? ` id="${attrs.figId}"` : "";
  const preAttrs = attrs.preId ? ` id="${attrs.preId}"` : "";
  const cap = attrs.noCap ? "" : `<figcaption>Caption</figcaption>`;
  return `<figure${figAttrs}><pre class="mermaid"${preAttrs}>${text}</pre>${cap}</figure>`;
}

describe("Core - Diagrams", () => {
  afterAll(flushIframes);

  it("renders all five diagram types", async () => {
    const body =
      wrap(flowchart) +
      wrap(sequence) +
      wrap(classDiag) +
      wrap(state) +
      wrap(pie);
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const cards = doc.querySelectorAll(".diagram-container");
    expect(cards).toHaveSize(5);
    cards.forEach(card => {
      expect(card.querySelector("svg.pele.diagram-svg--desktop"))
        .withContext("desktop SVG")
        .toBeTruthy();
    });
  });

  it("defines a max-width: 30em stylesheet rule positioning the toolbar's copy bubble at inset-inline-start: 100% and top: 50%", async () => {
    const doc = await makeRSDoc(makeStandardOps(null, wrap(flowchart)));
    const narrowRules = [];
    for (const style of doc.querySelectorAll("style")) {
      for (const rule of Array.from(style.sheet?.cssRules ?? [])) {
        if (rule.conditionText?.includes("max-width: 30em")) {
          narrowRules.push(...rule.cssRules);
        }
      }
    }
    const bubbleRule = narrowRules.find(
      rule =>
        rule.selectorText === ".diagramHeader .respec-button-copy-paste::after"
    );
    expect(bubbleRule)
      .withContext("a narrow-page rule for the toolbar bubble")
      .toBeDefined();
    expect(bubbleRule.style.getPropertyValue("inset-inline-start")).toBe(
      "100%"
    );
    expect(bubbleRule.style.getPropertyValue("top")).toBe("50%");
  });

  it("keeps the source in the source text and not in an attribute", async () => {
    const failing = "flowchrt LR\n  A --> B";
    const body = `
      ${wrap(flowchart, { preId: "drawn-card" })}
      ${wrap(failing, { preId: "error-card" })}
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));

    const drawnCard = doc.getElementById("drawn-card");
    const errorCard = doc.getElementById("error-card");

    expect(drawnCard.hasAttribute("data-diagram-source")).toBeFalse();
    expect(errorCard.hasAttribute("data-diagram-source")).toBeFalse();

    for (const [card, source] of [
      [drawnCard, flowchart],
      [errorCard, failing],
    ]) {
      const root = card.closest("figure") ?? card;
      const hasSourceAttr = [root, ...root.querySelectorAll("*")].some(el =>
        Array.from(el.attributes).some(attr => attr.value.includes(source))
      );
      expect(hasSourceAttr).toBeFalse();
    }

    expect(drawnCard.querySelector(".diagram-source").textContent).toBe(
      flowchart
    );

    const errorSource = Array.from(
      errorCard.querySelectorAll(".dg-code:not(.dg-code--hint)")
    )
      .map(el => el.textContent)
      .join("\n");
    expect(errorSource).toBe(failing);
  });

  it("neither runs nor draws a script payload in a label, and keeps it in the source", async () => {
    const body = wrap(
      `graph TD\n  A["&lt;img src=x onerror=window.__xss=1&gt;"] --> B`
    );
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.defaultView.__xss).toBeUndefined();

    const card = doc.querySelector(".diagram-container");
    expect(card.querySelector(".diagram-source").textContent).toContain(
      "onerror="
    );

    const svg = doc.querySelector("svg.pele");
    expect(svg.querySelector("script")).toBeNull();
    expect(svg.querySelector("img")).toBeNull();
    const hasOnAttr = Array.from(svg.querySelectorAll("*")).some(el =>
      Array.from(el.attributes).some(attr => attr.name.startsWith("on"))
    );
    expect(hasOnAttr).toBeFalse();

    const labelText = Array.from(
      svg.querySelectorAll("text, foreignObject"),
      el => el.textContent
    ).join(" ");
    expect(labelText).not.toContain("onerror");
    expect(labelText).not.toContain("<img");
  });

  it("marks the failing line for invalid diagrams with a line number", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(`graph TD\n  A -->`))
    );
    const card = doc.querySelector(".diagram-container");

    expect(card.classList).toContain("diagram-container--error");
    expect(card.querySelector(".dg-code--error")).toBeTruthy();

    const message = card.querySelector(".diagramHeader .diagram-error-message");
    expect(message).not.toBeNull();
    const messageText = message.textContent.trim();
    expect(messageText.startsWith("Error: ")).toBeTrue();
    expect(messageText.slice("Error: ".length).length).toBeGreaterThan(0);

    expect(card.querySelector(".dg-gutter--error").textContent).toBe("2");

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors).toHaveSize(1);
    expect(errors[0].message).toMatch(/line/i);
    expect(errors[0].hint).toBeTruthy();
    expect(errors[0].hint).not.toBe(errors[0].message);
    expect(errors[0].elements).toHaveSize(1);
    expect(errors[0].elements[0]).toBe(card);
  });

  it("reports an error for an invalid diagram even when not in a figure", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, `<pre class="mermaid">graph TD\n  A --></pre>`)
    );
    const card = doc.querySelector(".diagram-container");

    expect(card.classList).toContain("diagram-container--error");

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors).toHaveSize(1);
    expect(errors[0].elements).toHaveSize(1);
    expect(errors[0].elements[0]).toBe(card);
  });

  it("shows a hint and no marked line for a mistyped diagram name", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(`flowchrt TD\n  A --> B`))
    );
    const card = doc.querySelector(".diagram-container");

    expect(card.classList).toContain("diagram-container--error");
    expect(card.querySelector(".dg-code--error")).toBeNull();

    const message = card.querySelector(".diagramHeader .diagram-error-message");
    expect(message).not.toBeNull();
    const messageText = message.textContent.trim();
    expect(messageText.startsWith("Error: ")).toBeTrue();
    expect(messageText.slice("Error: ".length).length).toBeGreaterThan(0);

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors).toHaveSize(1);
    expect(errors[0].elements).toHaveSize(1);
    expect(errors[0].elements[0]).toBe(card);
  });

  it("moves the pre id to the card", async () => {
    const body = wrap(flowchart, { preId: "my-diagram-id" });
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const card = doc.getElementById("my-diagram-id");
    expect(card).toBeTruthy();
    expect(card.classList).toContain("diagram-container");
  });

  it("keeps all IDs unique and preserves author IDs", async () => {
    const accTitle = `flowchart LR\n  accTitle: Release flow\n  A --> B`;
    const body = `<div id="respec-diagram-0-title">Author Div</div>${wrap(
      accTitle
    )}${wrap(accTitle)}`;
    const doc = await makeRSDoc(makeStandardOps(null, body));

    // Without drawn diagrams there would be no duplicates to find.
    const cards = doc.querySelectorAll(".diagram-container");
    expect(cards).toHaveSize(2);
    cards.forEach(card => {
      expect(card.querySelector("svg[aria-labelledby]"))
        .withContext("diagram with an accessible title")
        .not.toBeNull();
    });

    const allIds = Array.from(doc.querySelectorAll("[id]")).map(el => el.id);
    const uniqueIds = new Set(allIds);
    expect(allIds.length).toBe(uniqueIds.size);
    expect(doc.getElementById("respec-diagram-0-title").textContent).toBe(
      "Author Div"
    );
  });

  it("keeps click links as anchors without link-to-dfn warnings", async () => {
    const body = wrap(
      `graph TD\n  A[Start] --> B[End]\n  click A "https://example.com" "go there"`
    );
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(
      doc.querySelector(`svg a[href^="https://example.com"]`)
    ).toBeTruthy();
    expect(warningFilters.filter("core/link-to-dfn")(doc)).toHaveSize(0);
    expect(errorFilters.filter("core/link-to-dfn")(doc)).toHaveSize(0);
  });

  it("flips faces and manages inert/focus states", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px; height: 600px"
    );
    const card = doc.querySelector(".diagram-container");
    const flipBtn = doc.querySelector(".diagram-flip-btn");
    const copyBtn = doc.querySelector(".respec-button-copy-paste");
    const front = doc.querySelector(".diagram-face--front");
    const back = doc.querySelector(".diagram-face--back");
    const header = doc.querySelector(".diagramHeader");

    expect(doc.defaultView.getComputedStyle(header).visibility).not.toBe(
      "hidden"
    );

    flipBtn.focus();
    expect(doc.activeElement).toBe(flipBtn);

    copyBtn.focus();
    expect(doc.activeElement).toBe(copyBtn);

    const initialLabel = flipBtn.getAttribute("aria-label");
    expect(card.classList).not.toContain("diagram-container--flipped");
    expect(flipBtn.getAttribute("aria-expanded")).toBe("false");
    expect(back.hasAttribute("inert")).toBeTrue();
    expect(front.hasAttribute("inert")).toBeFalse();

    flipBtn.focus();
    flipBtn.click();
    expect(card.classList).toContain("diagram-container--flipped");
    expect(flipBtn.getAttribute("aria-expanded")).toBe("true");
    expect(flipBtn.getAttribute("aria-label")).toBe(initialLabel);
    expect(back.hasAttribute("inert")).toBeFalse();
    expect(front.hasAttribute("inert")).toBeTrue();
    expect(doc.activeElement).toBe(flipBtn);

    copyBtn.focus();
    expect(doc.activeElement).toBe(copyBtn);

    flipBtn.focus();
    flipBtn.click();
    expect(card.classList).not.toContain("diagram-container--flipped");
    expect(flipBtn.getAttribute("aria-expanded")).toBe("false");
    expect(back.hasAttribute("inert")).toBeTrue();
    expect(front.hasAttribute("inert")).toBeFalse();
    expect(doc.activeElement).toBe(flipBtn);

    copyBtn.focus();
    expect(doc.activeElement).toBe(copyBtn);
  });

  it("ignores whitespace-only diagrams without warnings or errors", async () => {
    const body = wrap("   \n  \t", { preId: "empty-pre" });
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector(".diagram-container")).toBeNull();
    const pre = doc.getElementById("empty-pre");
    expect(pre).toBeTruthy();
    expect(pre.localName).toBe("pre");
    expect(errorFilters.filter("core/diagrams")(doc)).toHaveSize(0);
    expect(warningFilters.filter("core/diagrams")(doc)).toHaveSize(0);
  });

  it("does not define the global when there are no diagrams", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, `<p>Just some text.</p>`)
    );
    expect(doc.defaultView.pele).toBeUndefined();
  });

  it("asks for the renderer with a fetch that carries a 6 second timeout signal", async () => {
    const interceptScript = `<script>
      window.__timeoutCalls = [];
      const realTimeout = AbortSignal.timeout;
      AbortSignal.timeout = function(ms) {
        window.__timeoutCalls.push(ms);
        return realTimeout.call(AbortSignal, ms);
      };

      window.__peleFetchCalls = [];
      const realFetch = window.fetch;
      window.fetch = function(input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || String(input);
        if (!url.includes("respec-pele")) {
          return realFetch.apply(window, arguments);
        }
        window.__peleFetchCalls.push({ input, init });
        return realFetch.apply(window, arguments);
      };
    </script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, interceptScript + wrap(flowchart))
    );

    expect(doc.defaultView.__timeoutCalls).toContain(6000);
    expect(doc.defaultView.__peleFetchCalls).not.toHaveSize(0);
    const firstCall = doc.defaultView.__peleFetchCalls[0];
    expect(firstCall.init && firstCall.init.signal).toBeDefined();
    expect(
      firstCall.init.signal instanceof doc.defaultView.AbortSignal
    ).toBeTrue();
    expect(doc.querySelector(".diagram-container")).toBeTruthy();
  });

  it("moves on to the w3.org URL when the local file is slower than the timeout, and the slow file never runs", async () => {
    const interceptScript = `<script>
      let peleValue;
      window.__peleAssignments = [];
      Object.defineProperty(window, "pele", {
        configurable: true,
        get() {
          return peleValue;
        },
        set(val) {
          window.__peleAssignments.push(Date.now());
          peleValue = val;
        },
      });

      const realTimeout = AbortSignal.timeout;
      AbortSignal.timeout = function(ms) {
        if (ms === 6000) {
          return realTimeout.call(AbortSignal, 300);
        }
        return realTimeout.call(AbortSignal, ms);
      };

      const realFetch = window.fetch;
      let localUrl = null;
      window.__localRequests = [];
      window.__w3Requests = [];

      window.fetch = function(input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || String(input);
        if (!url.includes("respec-pele")) {
          return realFetch.apply(window, arguments);
        }
        if (url.includes("w3.org")) {
          window.__w3Requests.push(url);
          return realFetch(localUrl)
            .then(res => res.text())
            .then(text => new Response(text, { status: 200 }));
        }

        localUrl = url;
        window.__localRequests.push(url);
        const signal = init && init.signal;
        return new Promise((resolve, reject) => {
          let settled = false;
          const timer = setTimeout(async () => {
            if (settled) return;
            settled = true;
            try {
              const res = await realFetch(localUrl);
              resolve(res);
            } catch (err) {
              reject(err);
            }
          }, 1500);

          if (signal) {
            if (signal.aborted) {
              clearTimeout(timer);
              settled = true;
              reject(signal.reason || new DOMException("The operation was aborted", "AbortError"));
            } else {
              signal.addEventListener(
                "abort",
                () => {
                  if (settled) return;
                  clearTimeout(timer);
                  settled = true;
                  reject(signal.reason || new DOMException("The operation was aborted", "AbortError"));
                },
                { once: true }
              );
            }
          }
        });
      };
    </script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, interceptScript + wrap(flowchart))
    );
    await new Promise(resolve => setTimeout(resolve, 2500));

    expect(doc.defaultView.__w3Requests).toHaveSize(1);
    expect(doc.defaultView.__localRequests).toHaveSize(1);
    expect(doc.defaultView.__peleAssignments).toHaveSize(1);
    expect(doc.querySelector(".diagram-container")).toBeTruthy();
  });

  it("gives up on a diagram when the fonts never finish loading", async () => {
    const interceptScript = `<script>
      Object.defineProperty(document, "fonts", {
        configurable: true,
        value: {
          ready: new Promise(() => {}),
          status: "loading",
        },
      });

      const realSetTimeout = window.setTimeout;
      window.setTimeout = function(fn, delay, ...args) {
        if (typeof delay === "number" && delay >= 5000 && delay < 15000) {
          return realSetTimeout.call(window, fn, 200, ...args);
        }
        return realSetTimeout.apply(window, arguments);
      };
    </script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, interceptScript + wrap(flowchart))
    );

    const warnings = warningFilters.filter("core/diagrams")(doc);
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toMatch(/font/i);

    const pre = doc.querySelector("pre.mermaid");
    expect(pre).toBeTruthy();
    expect(pre.textContent.trim()).toBe(flowchart.trim());
    expect(doc.querySelectorAll(".diagram-container")).toHaveSize(0);
    expect(doc.querySelectorAll("svg")).toHaveSize(0);
  });

  it("grows the left bar from 1px to 8px when flipping and back again", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const flipBtn = card.querySelector(".diagram-flip-btn");

    const beforeAtRest = win.getComputedStyle(card, "::before");
    expect(beforeAtRest.content).not.toBe("none");
    expect(beforeAtRest.position).toBe("absolute");
    expect(parseFloat(beforeAtRest.backgroundSize)).toBe(1);
    expect(beforeAtRest.backgroundImage).not.toBe("none");

    flipBtn.click();
    await new Promise(r => setTimeout(r, 500));

    expect(
      parseFloat(win.getComputedStyle(card, "::before").backgroundSize)
    ).toBe(8);

    flipBtn.click();
    await new Promise(r => setTimeout(r, 500));

    expect(
      parseFloat(win.getComputedStyle(card, "::before").backgroundSize)
    ).toBe(1);
  });

  it("slides the label with the bar while the card flips", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const flipBtn = card.querySelector(".diagram-flip-btn");
    const label = card.querySelector(".diagram-label");

    const labelLeftRelative = () =>
      label.getBoundingClientRect().left - card.getBoundingClientRect().left;

    const restLabelLeft = labelLeftRelative();

    flipBtn.click();
    await new Promise(r => setTimeout(r, 120));

    const midWidth = parseFloat(
      win.getComputedStyle(card, "::before").backgroundSize
    );
    const midLabelLeft = labelLeftRelative();

    await new Promise(r => setTimeout(r, 500));

    const endLabelLeft = labelLeftRelative();

    expect(midWidth).toBeGreaterThan(1);
    expect(midWidth).toBeLessThan(8);
    expect(midLabelLeft).toBeGreaterThan(restLabelLeft);
    expect(midLabelLeft).toBeLessThan(endLabelLeft);
  });

  it("rounds the bar's corners with the card", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const before = win.getComputedStyle(card, "::before");

    expect(before.borderTopLeftRadius).toBe("4px");
    expect(before.borderBottomLeftRadius).toBe("4px");

    const errDoc = await makeRSDoc(
      makeStandardOps(null, wrap("flowchrt LR")),
      null,
      "display: block; width: 900px"
    );
    const errWin = errDoc.defaultView;
    const errSource = errDoc.querySelector(".diagram-error-source");

    expect(errWin.getComputedStyle(errSource).borderBottomRightRadius).toBe(
      "3px"
    );
  });

  it("turns the bar animation off for reduced motion", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;

    let matchingRule = null;
    for (const sheet of doc.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of rules) {
        if (
          rule.type !== win.CSSRule.MEDIA_RULE ||
          !rule.conditionText.includes("prefers-reduced-motion") ||
          !rule.conditionText.includes("reduce")
        ) {
          continue;
        }
        for (const inner of rule.cssRules) {
          if (
            inner.selectorText
              ?.split(",")
              .some(s => s.trim() === ".diagram-container::before")
          ) {
            matchingRule = inner;
            if (inner.style.transition === "none") break;
          }
        }
        if (matchingRule?.style.transition === "none") break;
      }
      if (matchingRule?.style.transition === "none") break;
    }

    expect(matchingRule).not.toBeNull();
    expect(matchingRule.style.transition).toBe("none");
  });

  it("styles the flipped card header as a tinted top band aligned near the left edge", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<style>*{transition:none !important}*::before,*::after{transition:none !important}</style>${wrap(flowchart)}`
      ),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const flipBtn = card.querySelector(".diagram-flip-btn");

    flipBtn.click();

    const header = card.querySelector(".diagramHeader, .diagram-header");
    expect(header).not.toBeNull();

    const headerStyle = win.getComputedStyle(header);
    expect(headerStyle.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(headerStyle.backgroundColor).not.toBe("transparent");
    expect(headerStyle.borderBottomWidth).toBe("1px");
    expect(parseFloat(headerStyle.paddingTop)).toBeGreaterThanOrEqual(6);

    const cardRect = card.getBoundingClientRect();
    const headerRect = header.getBoundingClientRect();
    const leftOffset = headerRect.left - cardRect.left;
    expect(leftOffset).toBeGreaterThanOrEqual(7);
    expect(leftOffset).toBeLessThanOrEqual(9);
  });

  it("gives the flipped card label a transparent background and body text color", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<style>*{transition:none !important}*::before,*::after{transition:none !important}:root:root{--text:#222;--bg:#fff}body{color:#222}</style>${wrap(flowchart)}`
      ),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const flipBtn = card.querySelector(".diagram-flip-btn");

    flipBtn.click();

    const label = card.querySelector(".diagram-label");
    expect(label).not.toBeNull();

    const labelStyle = win.getComputedStyle(label);
    const bodyColor = win.getComputedStyle(doc.body).color;
    expect(["rgba(0, 0, 0, 0)", "transparent"]).toContain(
      labelStyle.backgroundColor
    );
    expect(labelStyle.color).toBe(bodyColor);
  });

  it("leaves at least 8px of space between the header band and the source text", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<style>*{transition:none !important}*::before,*::after{transition:none !important}</style>${wrap(flowchart)}`
      ),
      null,
      "display: block; width: 900px"
    );
    const card = doc.querySelector(".diagram-container");
    const flipBtn = card.querySelector(".diagram-flip-btn");

    flipBtn.click();

    const header = card.querySelector(".diagramHeader, .diagram-header");
    const source = card.querySelector(".diagram-source");
    expect(header).not.toBeNull();
    expect(source).not.toBeNull();

    const headerRect = header.getBoundingClientRect();
    const sourceRect = source.getBoundingClientRect();
    expect(sourceRect.top - headerRect.bottom).toBeGreaterThanOrEqual(8);
  });

  it("does not shift the card width or .diagram-flip left edge when flipping", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<style>*{transition:none !important}*::before,*::after{transition:none !important}</style>${wrap(flowchart)}`
      ),
      null,
      "display: block; width: 900px"
    );
    const card = doc.querySelector(".diagram-container");
    const flip = card.querySelector(".diagram-flip");
    const flipBtn = card.querySelector(".diagram-flip-btn");
    expect(flip).not.toBeNull();

    const cardWidthBefore = card.getBoundingClientRect().width;
    const flipLeftBefore = flip.getBoundingClientRect().left;

    flipBtn.click();

    const cardWidthAfter = card.getBoundingClientRect().width;
    const flipLeftAfter = flip.getBoundingClientRect().left;
    expect(cardWidthAfter).toBe(cardWidthBefore);
    expect(flipLeftAfter).toBe(flipLeftBefore);
  });

  it("never displays the ::before bar on an error card", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        `<style>*{transition:none !important}*::before,*::after{transition:none !important}</style>${wrap("invalid mermaid syntax %%%")}`
      ),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const errorCard = doc.querySelector(".diagram-container--error");
    expect(errorCard).not.toBeNull();

    expect(win.getComputedStyle(errorCard, "::before").content).toBe("none");

    const flipBtn = errorCard.querySelector(".diagram-flip-btn");
    if (flipBtn) {
      flipBtn.click();
      expect(win.getComputedStyle(errorCard, "::before").content).toBe("none");
    }
  });

  it("gives the source face header and the error header the same height", async () => {
    const body = `
      <style>*{transition:none !important}</style>
      ${wrap(flowchart)}
      ${wrap("flowchrt LR")}
    `;
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "display: block; width: 1100px"
    );

    const flipBtn = doc.querySelector(".diagram-flip-btn");
    expect(flipBtn).not.toBeNull();
    flipBtn.click();

    const headers = [...doc.querySelectorAll(".diagramHeader")].filter(header =>
      header.querySelector(".respec-button-copy-paste")
    );
    expect(headers.length).toBe(2);

    const [sourceHeader, errorHeader] = headers;
    const sourceHeaderHeight = sourceHeader.getBoundingClientRect().height;
    const errorHeaderHeight = errorHeader.getBoundingClientRect().height;
    expect(sourceHeaderHeight).toBeGreaterThan(0);
    expect(errorHeaderHeight).toBeGreaterThan(0);
    expect(
      Math.abs(sourceHeaderHeight - errorHeaderHeight)
    ).toBeLessThanOrEqual(0.5);

    // The drawn card's buttons sit inside the bordered toolbar box.
    const sourceCopyBtn = sourceHeader.querySelector(".diagram-toolbar");
    const errorCopyBtn = errorHeader.querySelector(".respec-button-copy-paste");
    expect(sourceCopyBtn).not.toBeNull();
    expect(errorCopyBtn).not.toBeNull();

    const sourceCopyHeight = sourceCopyBtn.getBoundingClientRect().height;
    const errorCopyHeight = errorCopyBtn.getBoundingClientRect().height;
    expect(sourceCopyHeight).toBeGreaterThan(0);
    expect(errorCopyHeight).toBeGreaterThan(0);
    expect(Math.abs(sourceCopyHeight - errorCopyHeight)).toBeLessThanOrEqual(
      0.5
    );
  });

  it("keeps the toolbar in the same place when flipping to the source", async () => {
    const body = `
      <style>*{transition:none !important}</style>
      ${wrap(flowchart)}
    `;

    for (const display of [
      "display: block; width: 1100px",
      "display: block; width: 400px",
    ]) {
      const doc = await makeRSDoc(makeStandardOps(null, body), null, display);

      const container = doc.querySelector(".diagram-container");
      const toolbar = doc.querySelector(".diagram-toolbar");
      const flipBtn = doc.querySelector(".diagram-flip-btn");
      expect(container).not.toBeNull();
      expect(toolbar).not.toBeNull();
      expect(flipBtn).not.toBeNull();

      const measure = () => {
        const cardRect = container.getBoundingClientRect();
        const toolbarRect = doc
          .querySelector(".diagram-toolbar")
          .getBoundingClientRect();
        return {
          top: toolbarRect.top - cardRect.top,
          right: cardRect.right - toolbarRect.right,
        };
      };

      const before = measure();
      flipBtn.click();
      const after = measure();

      expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(after.right - before.right)).toBeLessThanOrEqual(0.5);
    }
  });

  it("rounds the source face to fit inside the card's rounded outline", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 1100px"
    );

    const container = doc.querySelector(".diagram-container");
    const back = doc.querySelector(".diagram-face--back");
    expect(container).toBeTruthy();
    expect(back).toBeTruthy();

    const containerStyle = doc.defaultView.getComputedStyle(container);
    const backStyle = doc.defaultView.getComputedStyle(back);

    const corners = [
      ["borderTopLeftRadius", "borderTopWidth", "borderLeftWidth"],
      ["borderTopRightRadius", "borderTopWidth", "borderRightWidth"],
      ["borderBottomRightRadius", "borderBottomWidth", "borderRightWidth"],
      ["borderBottomLeftRadius", "borderBottomWidth", "borderLeftWidth"],
    ];

    for (const [radiusProp, sideA, sideB] of corners) {
      const containerRadius = parseFloat(containerStyle[radiusProp]);
      const borderA = parseFloat(containerStyle[sideA]);
      const borderB = parseFloat(containerStyle[sideB]);
      const backRadius = parseFloat(backStyle[radiusProp]);

      expect(containerRadius)
        .withContext(`${radiusProp} on .diagram-container`)
        .toBeGreaterThan(0);
      expect(borderA)
        .withContext(`${sideA} on .diagram-container`)
        .toBeGreaterThan(0);
      expect(borderB)
        .withContext(`${sideB} on .diagram-container`)
        .toBeGreaterThan(0);

      for (const borderWidth of [borderA, borderB]) {
        const expected = containerRadius - borderWidth;
        expect(Math.abs(backRadius - expected))
          .withContext(
            `${radiusProp}: back=${backRadius}px, expected=${expected}px`
          )
          .toBeLessThanOrEqual(0.5);
      }
    }
  });

  it("keeps the toolbar and copy button icons readable on light and dark pages", async () => {
    const linearize = channel => {
      const c = channel / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([r, g, b]) =>
      0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
    const contrastRatio = (fg, bg) => {
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const themes = [
      { name: "light", text: "#222222", bg: "#ffffff" },
      { name: "dark", text: "#dddddd", bg: "#000000" },
    ];

    for (const { name, text, bg } of themes) {
      const body = `
        <style>:root:root{--text:${text};--bg:${bg}}body{background:${bg};color:${text}}</style>
        ${wrap(flowchart)}
        ${wrap("flowchrt LR")}
      `;
      const doc = await makeRSDoc(
        makeStandardOps(null, body),
        null,
        "display: block; width: 1100px"
      );

      const toRgb = (color, baseBg) => {
        const canvas = doc.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext("2d");
        if (baseBg) {
          ctx.fillStyle = baseBg;
          ctx.fillRect(0, 0, 1, 1);
        }
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return [r, g, b];
      };

      const errorCard = doc.querySelector(".diagram-container--error");
      expect(errorCard).withContext(`${name} page: error card`).not.toBeNull();

      const errorCopyBtn = errorCard.querySelector(".respec-button-copy-paste");
      const drawnCopyBtn =
        [...doc.querySelectorAll(".respec-button-copy-paste")].find(
          btn => !errorCard.contains(btn)
        ) ?? null;
      const flipBtn = doc.querySelector(".diagram-flip-btn");

      const bgRgb = toRgb(bg);
      const targets = [
        { label: "drawn card copy button", el: drawnCopyBtn },
        { label: "error card copy button", el: errorCopyBtn },
        { label: "flip button", el: flipBtn },
      ];

      for (const { label, el } of targets) {
        expect(el).withContext(`${name} page: ${label}`).not.toBeNull();
        const color = doc.defaultView.getComputedStyle(el).color;
        const ratio = contrastRatio(toRgb(color, bg), bgRgb);
        expect(ratio)
          .withContext(`${name} page: ${label} (${color} on ${bg})`)
          .toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("gives the error card's buttons the error colors on dark pages", async () => {
    const body = `${wrap("flowchrt LR")}`;
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "display: block; width: 1100px"
    );

    let matchingRule = null;
    const walkRules = (rules, inDarkMedia = false) => {
      for (const rule of rules) {
        const isDarkMedia =
          inDarkMedia ||
          (typeof rule.conditionText === "string" &&
            rule.conditionText.includes("prefers-color-scheme: dark"));

        if (
          inDarkMedia &&
          rule.selectorText === ".diagram-container--error" &&
          rule.style
        ) {
          const btnColor = rule.style
            .getPropertyValue("--diagram-btn-color")
            .trim();
          const btnBorder = rule.style
            .getPropertyValue("--diagram-btn-border")
            .trim();
          if (btnColor && btnBorder) {
            matchingRule = rule;
            return;
          }
        }

        if (rule.cssRules) {
          walkRules(rule.cssRules, isDarkMedia);
          if (matchingRule) return;
        }
      }
    };

    for (const sheet of doc.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      walkRules(rules);
      if (matchingRule) break;
    }

    expect(matchingRule).not.toBeNull();
    if (!matchingRule) return;

    expect(
      matchingRule.style.getPropertyValue("--diagram-btn-color")
    ).toContain("--diagram-error-color");
    expect(
      matchingRule.style.getPropertyValue("--diagram-btn-border")
    ).toContain("--diagram-error-border");
  });

  it("shows a red copy icon on the error card when the page is dark", async () => {
    const body = `${wrap("flowchrt LR")}`;
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "display: block; width: 1100px"
    );
    const win = doc.defaultView;

    const copyBtn = doc.querySelector(
      ".diagram-container--error .respec-button-copy-paste"
    );
    expect(copyBtn).not.toBeNull();

    if (!win.matchMedia("(prefers-color-scheme: dark)").matches) {
      return;
    }

    const color = win.getComputedStyle(copyBtn).color;
    const canvas = doc.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, , b] = ctx.getImageData(0, 0, 1, 1).data;
    expect(r).toBeGreaterThan(b);
  });

  it("does not request the w3.org URL when the local file answers", async () => {
    const interceptScript = `<script>
      window.__peleRequests = [];
      const realFetch = window.fetch;
      window.fetch = function(input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || String(input);
        if (!url.includes("respec-pele")) {
          return realFetch.apply(window, arguments);
        }
        window.__peleRequests.push(url);
        return realFetch.apply(window, arguments);
      };
    </script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, interceptScript + wrap(flowchart))
    );

    expect(doc.defaultView.__peleRequests).toHaveSize(1);
    expect(
      doc.defaultView.__peleRequests[0].endsWith("respec-pele.js")
    ).toBeTrue();
    expect(doc.querySelector(".diagram-container")).toBeTruthy();
  });

  it("tries the w3.org URL when the local file answers with an error status", async () => {
    const interceptScript = `<script>
      let peleValue;
      window.__peleAssignments = [];
      Object.defineProperty(window, "pele", {
        configurable: true,
        get() {
          return peleValue;
        },
        set(val) {
          window.__peleAssignments.push(Date.now());
          peleValue = val;
        },
      });

      let localUrl = null;
      window.__peleRequests = [];
      const realFetch = window.fetch;
      window.fetch = function(input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || String(input);
        if (!url.includes("respec-pele")) {
          return realFetch.apply(window, arguments);
        }
        window.__peleRequests.push(url);
        if (url.includes("w3.org")) {
          return realFetch(localUrl)
            .then(res => res.text())
            .then(text => new Response(text, { status: 200 }));
        }
        localUrl = url;
        return Promise.resolve(new Response("", { status: 500 }));
      };
    </script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, interceptScript + wrap(flowchart))
    );

    expect(doc.defaultView.__peleRequests).toHaveSize(2);
    expect(
      doc.defaultView.__peleRequests[0].endsWith("respec-pele.js")
    ).toBeTrue();
    expect(doc.defaultView.__peleRequests[1]).toBe(
      "https://www.w3.org/Tools/respec/respec-pele"
    );
    expect(doc.defaultView.__peleAssignments).toHaveSize(1);
    expect(doc.querySelector(".diagram-container")).toBeTruthy();
  });

  it("warns once and leaves the pre untouched when both URLs fail", async () => {
    const interceptScript = `<script>
      const realFetch = window.fetch;
      window.fetch = function(input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || String(input);
        if (!url.includes("respec-pele")) {
          return realFetch.apply(window, arguments);
        }
        return Promise.resolve(new Response("", { status: 404 }));
      };
    </script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, interceptScript + wrap(flowchart))
    );
    const pre = doc.querySelector("pre.mermaid");
    expect(pre).toBeTruthy();
    expect(pre.classList.contains("hljs")).toBeFalse();
    expect(pre.querySelector(".hljs")).toBeNull();
    expect(doc.querySelector(".diagram-container")).toBeNull();
    expect(warningFilters.filter("core/diagrams")(doc)).toHaveSize(1);
  });

  it("does not run the body of a response with an error status", async () => {
    const interceptScript = `<script>
      let localUrl = null;
      const realFetch = window.fetch;
      window.fetch = function(input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || String(input);
        if (!url.includes("respec-pele")) {
          return realFetch.apply(window, arguments);
        }
        if (url.includes("w3.org")) {
          return realFetch(localUrl)
            .then(res => res.text())
            .then(text => new Response(text, { status: 200 }));
        }
        localUrl = url;
        return Promise.resolve(
          new Response("window.__errorBodyRan = true;", { status: 404 })
        );
      };
    </script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, interceptScript + wrap(flowchart))
    );

    expect(doc.defaultView.__errorBodyRan).toBeUndefined();
    expect(doc.querySelector(".diagram-container")).toBeTruthy();
  });

  it("leaves no renderer text in the document after it loads", async () => {
    const doc = await makeRSDoc(makeStandardOps(null, wrap(flowchart)));

    for (const script of doc.querySelectorAll("script")) {
      expect(script.textContent).not.toContain("var pele=");
    }
    expect(doc.documentElement.outerHTML).not.toContain("var pele=");
    expect(doc.querySelector(".diagram-container")).toBeTruthy();
  });

  it("warns about missing figures, but not missing figcaptions", async () => {
    const body = `<pre class="mermaid">${flowchart}</pre>${wrap(sequence, {
      noCap: true,
    })}`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const warnings = warningFilters.filter("core/diagrams")(doc);
    expect(warnings).toHaveSize(1);
    expect(warnings[0].elements[0].localName).toBe("pre");
  });

  it("sets aria-labelledby to the figcaption ID, generating one if missing", async () => {
    const body = wrap(flowchart) + wrap(sequence, { noCap: true });
    const doc = await makeRSDoc(makeStandardOps(null, body));

    const cards = doc.querySelectorAll(".diagram-container");
    expect(cards).toHaveSize(2);

    const cap1 = cards[0].closest("figure").querySelector("figcaption");
    expect(cap1.id).toBeTruthy();
    expect(cards[0].getAttribute("aria-labelledby")).toBe(cap1.id);
    const fallbackLabel = doc.getElementById(
      cards[1].getAttribute("aria-labelledby")
    );
    expect(fallbackLabel).toBe(cards[1].querySelector(".diagram-label"));
  });

  it("toggles between mobile and desktop SVGs for wide diagrams based on width", async () => {
    const wide =
      "flowchart LR\n  A[Start] --> B[Middle step] --> C[Another step] --> D[End]";
    const narrow = "flowchart LR\n  X --> Y";
    const body =
      wrap(wide, { figId: "fig-wide" }) + wrap(narrow, { figId: "fig-narrow" });

    const doc3000 = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "width: 3000px; display: block"
    );
    const wideCard3000 = doc3000.querySelector("#fig-wide .diagram-container");
    const desktopSvg3000 = wideCard3000.querySelector(".diagram-svg--desktop");
    const W = desktopSvg3000.viewBox.baseVal.width;
    expect(W).toBeGreaterThan(400);

    const frontMax = wideCard3000
      .querySelector(".diagram-face--front")
      .getBoundingClientRect().width;
    expect(Math.floor(W * 0.75) + 30).toBeLessThan(frontMax);
    const docRef = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "width: 600px; display: block"
    );
    const frontRef = docRef
      .querySelector("#fig-wide .diagram-face--front")
      .getBoundingClientRect().width;
    const pad = 600 - frontRef;
    const switchPoint = Math.floor(W * 0.75);

    const doc400 = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "width: 400px; display: block"
    );
    const wideCard400 = doc400.querySelector("#fig-wide .diagram-container");
    const front400 = wideCard400
      .querySelector(".diagram-face--front")
      .getBoundingClientRect().width;
    expect(
      doc400.defaultView.getComputedStyle(
        wideCard400.querySelector(".diagram-svg--mobile")
      ).display
    )
      .withContext(`W: ${W}, front: ${front400}, switch: ${switchPoint}`)
      .not.toBe("none");
    expect(
      doc400.defaultView.getComputedStyle(
        wideCard400.querySelector(".diagram-svg--desktop")
      ).display
    )
      .withContext(`W: ${W}, front: ${front400}, switch: ${switchPoint}`)
      .toBe("none");

    const wideFrame = Math.min(W + 100, frontMax - 10) + pad;
    const docWide = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      `width: ${wideFrame}px; display: block`
    );
    const wideCardWide = docWide.querySelector("#fig-wide .diagram-container");
    const frontWide = wideCardWide
      .querySelector(".diagram-face--front")
      .getBoundingClientRect().width;
    expect(
      docWide.defaultView.getComputedStyle(
        wideCardWide.querySelector(".diagram-svg--mobile")
      ).display
    )
      .withContext(`W: ${W}, front: ${frontWide}, switch: ${switchPoint}`)
      .toBe("none");
    expect(
      docWide.defaultView.getComputedStyle(
        wideCardWide.querySelector(".diagram-svg--desktop")
      ).display
    )
      .withContext(`W: ${W}, front: ${frontWide}, switch: ${switchPoint}`)
      .not.toBe("none");

    const narrowCard400 = doc400.querySelector(
      "#fig-narrow .diagram-container"
    );
    expect(narrowCard400.querySelector(".diagram-svg--mobile")).toBeNull();
    expect(
      doc400.defaultView.getComputedStyle(
        narrowCard400.querySelector(".diagram-svg--desktop")
      ).display
    ).not.toBe("none");
  });

  it("keeps SVGs and runtime script, and drops leaked flipped state when exported", async () => {
    const rsDoc = await makeRSDoc(makeStandardOps(null, wrap(flowchart)));
    rsDoc.querySelector(".diagram-flip-btn").click();

    const doc = await getExportedDoc(rsDoc);
    expect(doc.getElementById("respec-diagrams-runtime")).toBeTruthy();

    const exportCard = doc.querySelector(".diagram-container");
    expect(exportCard.querySelector("svg.pele")).toBeTruthy();
    expect(
      exportCard.classList.contains("diagram-container--flipped")
    ).toBeFalse();
    expect(
      exportCard
        .querySelector(".diagram-flip-btn")
        .getAttribute("aria-expanded")
    ).toBe("false");
    expect(
      exportCard.querySelector(".diagram-face--back").hasAttribute("inert")
    ).toBeTrue();

    exportCard.querySelector(".diagram-flip-btn").click();
    expect(
      exportCard.classList.contains("diagram-container--flipped")
    ).toBeTrue();
  });

  it("localizes the flip button's aria-label", async () => {
    const langs = ["en", "cs", "de", "es", "fr", "ja", "ko", "nl", "zh"];
    let enLabel = "";

    for (const lang of langs) {
      const opts = {
        config: makeBasicConfig(),
        htmlAttrs: { lang },
        body: makeDefaultBody() + wrap(flowchart),
      };
      const doc = await makeRSDoc(opts);
      const label = doc
        .querySelector(".diagram-flip-btn")
        .getAttribute("aria-label");

      expect(label).withContext(`lang ${lang}`).toBeTruthy();
      if (lang === "en") {
        enLabel = label;
      } else {
        expect(label).withContext(`lang ${lang}`).not.toBe(enLabel);
      }
    }
  }, 60000);

  describe("copying the source", () => {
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

    it("copies exactly the source text in live and exported documents", async () => {
      const rsDoc = await makeRSDoc(makeStandardOps(null, wrap(flowchart)));

      let copied = stubClipboard(rsDoc.defaultView);
      rsDoc.querySelector(".respec-button-copy-paste").click();
      await new Promise(r => setTimeout(r, 0));
      expect(copied).toEqual([flowchart]);

      const doc = await getExportedDoc(rsDoc);
      copied = stubClipboard(doc.defaultView);
      doc.querySelector(".respec-button-copy-paste").click();
      await new Promise(r => setTimeout(r, 0));
      expect(copied).toEqual([flowchart]);
    });

    it("copies a multi-line source exactly from a drawn card", async () => {
      const source = "flowchart LR\n  A[One] --> B[Two]\n  B --> C[Three]";
      const rsDoc = await makeRSDoc(makeStandardOps(null, wrap(source)));

      const copied = stubClipboard(rsDoc.defaultView);
      rsDoc.querySelector(".respec-button-copy-paste").click();
      await new Promise(r => setTimeout(r, 0));

      expect(copied).toEqual([source]);
    });

    it("copies a multi-line source exactly from an error card, without line numbers or the message", async () => {
      const source = "flowchart LR\n  A[One --> B\n  B --> C";
      const rsDoc = await makeRSDoc(makeStandardOps(null, wrap(source)));

      expect(rsDoc.querySelector(".diagram-container--error")).not.toBeNull();

      const copied = stubClipboard(rsDoc.defaultView);
      rsDoc.querySelector(".respec-button-copy-paste").click();
      await new Promise(r => setTimeout(r, 0));

      expect(copied).toEqual([source]);
      expect(copied[0]).not.toContain("Parse error");
    });
  });

  it("switches to the phone layout at three quarters of each diagram's own width", async () => {
    const wide =
      "flowchart LR\n  A[Start] --> B[Middle step] --> C[Another step] --> D[End]";

    const doc3000 = await makeRSDoc(
      makeStandardOps(null, wrap(wide, { figId: "fig-wide" })),
      null,
      "width: 3000px; display: block"
    );
    const card3000 = doc3000.querySelector("#fig-wide .diagram-container");
    const desktopSvg3000 = card3000.querySelector(".diagram-svg--desktop");
    const W = desktopSvg3000.viewBox.baseVal.width;
    expect(W).toBeGreaterThan(400);

    const frontMax = card3000
      .querySelector(".diagram-face--front")
      .getBoundingClientRect().width;
    expect(Math.floor(W * 0.75) + 30).toBeLessThan(frontMax);
    const docRef = await makeRSDoc(
      makeStandardOps(null, wrap(wide, { figId: "fig-wide" })),
      null,
      "width: 600px; display: block"
    );
    const frontRef = docRef
      .querySelector("#fig-wide .diagram-face--front")
      .getBoundingClientRect().width;
    const pad = 600 - frontRef;
    const switchPoint = Math.floor(W * 0.75);

    const fronts = [];
    let hasAbove = false;
    let hasJustAbove = false;
    let hasBelow = false;

    for (const width of [
      Math.min(W + 100, frontMax - 10) + pad,
      Math.floor(W * 0.75) + 20 + pad,
      Math.floor(W * 0.75) - 20 + pad,
      Math.max(300, Math.floor(W * 0.75) - 100) + pad,
    ]) {
      const doc = await makeRSDoc(
        makeStandardOps(null, wrap(wide, { figId: "fig-wide" })),
        null,
        `width: ${width}px; display: block`
      );
      const card = doc.querySelector("#fig-wide .diagram-container");
      const desktopSvg = card.querySelector(".diagram-svg--desktop");
      const mobileSvg = card.querySelector(".diagram-svg--mobile");
      const front = card
        .querySelector(".diagram-face--front")
        .getBoundingClientRect().width;

      fronts.push(front);
      if (front > switchPoint + 30) hasAbove = true;
      if (front > switchPoint && front < W * 0.9) hasJustAbove = true;
      if (front < switchPoint - 30) hasBelow = true;

      const desktopDisplay =
        doc.defaultView.getComputedStyle(desktopSvg).display;
      const mobileDisplay = doc.defaultView.getComputedStyle(mobileSvg).display;

      if (front <= switchPoint) {
        expect(mobileDisplay)
          .withContext(`W: ${W}, front: ${front}, switch: ${switchPoint}`)
          .not.toBe("none");
        expect(desktopDisplay)
          .withContext(`W: ${W}, front: ${front}, switch: ${switchPoint}`)
          .toBe("none");
      } else {
        expect(desktopDisplay)
          .withContext(`W: ${W}, front: ${front}, switch: ${switchPoint}`)
          .not.toBe("none");
        expect(mobileDisplay)
          .withContext(`W: ${W}, front: ${front}, switch: ${switchPoint}`)
          .toBe("none");
      }
    }

    expect(hasAbove)
      .withContext(
        `above the switch point: W ${W}, switch ${switchPoint}, fronts ${fronts}`
      )
      .toBeTrue();
    expect(hasJustAbove)
      .withContext(
        `just above the switch point: W ${W}, switch ${switchPoint}, fronts ${fronts}`
      )
      .toBeTrue();
    expect(hasBelow)
      .withContext(
        `below the switch point: W ${W}, switch ${switchPoint}, fronts ${fronts}`
      )
      .toBeTrue();
  });

  it("gives two diagrams of different widths different switch points", async () => {
    const wide =
      "flowchart LR\n  A[Author writes text] --> B[Validate] --> C[Render SVG] --> D[Insert in page] --> E[Save HTML] --> F[Publish]";
    const medium = "flowchart LR\n  A[Start] --> B[Middle step] --> C[End]";
    const body =
      wrap(wide, { figId: "fig-wide" }) + wrap(medium, { figId: "fig-medium" });

    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "width: 760px; display: block"
    );

    const desktopWide = doc.querySelector("#fig-wide .diagram-svg--desktop");
    const desktopMedium = doc.querySelector(
      "#fig-medium .diagram-svg--desktop"
    );

    const wWide = desktopWide.viewBox.baseVal.width;
    const wMedium = desktopMedium.viewBox.baseVal.width;

    expect(wMedium)
      .withContext("medium diagram must be wider than 320px")
      .toBeGreaterThan(320);
    expect(wMedium)
      .withContext("medium diagram must be narrower than wide diagram")
      .toBeLessThan(wWide);

    const frontWide = doc
      .querySelector("#fig-wide .diagram-face--front")
      .getBoundingClientRect().width;
    const frontMedium = doc
      .querySelector("#fig-medium .diagram-face--front")
      .getBoundingClientRect().width;

    expect(frontWide)
      .withContext("front-face width is at or below wide switch point")
      .toBeLessThanOrEqual(Math.floor(wWide * 0.75));
    expect(frontMedium)
      .withContext("front-face width is above medium switch point")
      .toBeGreaterThan(Math.floor(wMedium * 0.75));

    const wideDesktopDisplay =
      doc.defaultView.getComputedStyle(desktopWide).display;
    const wideMobileDisplay = doc.defaultView.getComputedStyle(
      doc.querySelector("#fig-wide .diagram-svg--mobile")
    ).display;
    expect(wideMobileDisplay).not.toBe("none");
    expect(wideDesktopDisplay).toBe("none");

    const mediumDesktopDisplay =
      doc.defaultView.getComputedStyle(desktopMedium).display;
    const mediumMobileDisplay = doc.defaultView.getComputedStyle(
      doc.querySelector("#fig-medium .diagram-svg--mobile")
    ).display;
    expect(mediumDesktopDisplay).not.toBe("none");
    expect(mediumMobileDisplay).toBe("none");
  });

  it("takes its colors from the page variables", async () => {
    const style = "<style>:root:root { --text: #eee; --bg: #111; }</style>";
    const body = style + wrap(flowchart, { figId: "fig-colors" });
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "width: 800px; display: block"
    );
    const card = doc.querySelector("#fig-colors .diagram-container");
    const computed = doc.defaultView.getComputedStyle(card);

    expect(computed.getPropertyValue("--pele-fg").trim()).toBe("#eee");
    expect(computed.getPropertyValue("--pele-bg").trim()).toBe("#111");
  });

  it("paints the error card with the page's issue color", async () => {
    const style = "<style>:root:root { --issue-bg: rgb(1, 2, 3); }</style>";
    const broken = "graph TD\n  A -->";
    const body = style + wrap(broken, { figId: "fig-err" });
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "width: 800px; display: block"
    );
    const errorCard = doc.querySelector("#fig-err .diagram-container--error");

    expect(doc.defaultView.getComputedStyle(errorCard).backgroundColor).toBe(
      "rgb(1, 2, 3)"
    );
  });

  it("keeps an author's figcaption id and labels the card with it", async () => {
    const body = `<figure><pre class="mermaid">${flowchart}</pre><figcaption id="my-caption">Caption</figcaption></figure>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const card = doc.querySelector(".diagram-container");
    const cap = card.closest("figure").querySelector("figcaption");
    expect(cap.id).toBe("my-caption");
    expect(card.getAttribute("aria-labelledby")).toBe("my-caption");
  });

  it("reports an unexpected error on that diagram and still draws the others", async () => {
    const script = `<script>window.pele = { render(source) { if (source.includes("BROKEN")) { throw new Error("boom"); } return { svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', width: 10 }; } };</script>`;
    const body = script + wrap("BROKEN") + wrap(flowchart);
    const doc = await makeRSDoc(makeStandardOps(null, body));

    const containers = doc.querySelectorAll(".diagram-container");
    expect(containers.length).toBe(1);

    const pre = doc.querySelector("pre.mermaid");
    expect(pre).not.toBeNull();
    expect(pre.textContent).toBe("BROKEN");

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors.length).toBe(1);
    expect(errors[0].message).toMatch(/^Could not draw a diagram/);
    expect(errors[0].elements[0]).toBe(pre);
    expect(errors[0].cause.name).toBe("Error");
    expect(errors[0].cause.message).toBe("boom");
  });

  it("reports an error and leaves the pre when the renderer returns something that is not an SVG", async () => {
    const script = `<script>window.pele = { render() { return { svg: "not svg", width: 400 }; } };</script>`;
    const body = script + wrap(flowchart);
    const doc = await makeRSDoc(makeStandardOps(null, body));

    expect(doc.querySelector(".diagram-container")).toBeNull();
    const pre = doc.querySelector("pre.mermaid");
    expect(pre).not.toBeNull();

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors.length).toBe(1);
    expect(errors[0].message).toMatch(/^Could not draw a diagram/);
    expect(errors[0].elements[0]).toBe(pre);
    expect(errors[0].cause.message).toContain("did not return valid SVG");
  });

  it("keeps a single layout when the phone layout is not narrower", async () => {
    const script = `<script>
      window.__calls = [];
      window.pele = {
        render(source, options) {
          window.__calls.push({ options });
          return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" width="400" height="100"><text x="5" y="50">stub</text></svg>', width: 400 };
        }
      };
    </script>`;
    const body = script + wrap(flowchart);
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const calls = doc.defaultView.__calls;
    expect(calls.length).withContext("stub recorded two calls").toBe(2);
    expect(calls[1].options.maxWidth)
      .withContext("second call's options.maxWidth is 320")
      .toBe(320);
    const front = doc.querySelector(".diagram-face--front");
    const svgs = front.querySelectorAll("svg");
    expect(svgs.length).toBe(1);
    expect(svgs[0].classList.contains("diagram-svg--desktop")).toBeTrue();
    expect(front.querySelector(".diagram-svg--mobile")).toBeNull();
  });

  it("sizes the card to the source face when flipped and clears the size when flipped back", async () => {
    const body = wrap(flowchart);
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "display: block; width: 800px"
    );
    const btn = doc.querySelector(".diagram-flip-btn");
    const flip = doc.querySelector(".diagram-flip");
    const back = doc.querySelector(".diagram-face--back");
    expect(back.scrollHeight)
      .withContext("back.scrollHeight is greater than 0")
      .toBeGreaterThan(0);
    btn.click();
    expect(flip.style.minHeight).toBe(`${back.scrollHeight}px`);
    expect(flip.style.minHeight).not.toBe("");
    btn.click();
    expect(flip.style.minHeight).toBe("");
  });

  it("paints the copy icon in the toolbar's text color", async () => {
    const body = wrap(flowchart);
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      undefined,
      "width: 800px; height: 600px"
    );
    const btn = doc.querySelector(".diagramHeader .respec-button-copy-paste");
    const svg = btn.querySelector("svg");
    const btnStyle = doc.defaultView.getComputedStyle(btn);
    const svgStyle = doc.defaultView.getComputedStyle(svg);
    expect(svgStyle.fill).toBe(btnStyle.color);
    btn.style.color = "rgb(10, 20, 30)";
    expect(doc.defaultView.getComputedStyle(svg).fill).toBe("rgb(10, 20, 30)");
  });

  it("does not insert an empty style element when no diagram needs a phone layout", async () => {
    const narrowSource = "flowchart LR\n  X --> Y";
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(narrowSource) + wrap(narrowSource))
    );

    const fronts = doc.querySelectorAll(".diagram-face--front");
    expect(fronts)
      .withContext("premise: there are exactly 2 front faces")
      .toHaveSize(2);
    for (const front of fronts) {
      expect(front.querySelectorAll("svg"))
        .withContext("premise: exactly 1 SVG per front face")
        .toHaveSize(1);
    }

    const styles = doc.head.querySelectorAll("style");
    for (const style of styles) {
      expect(style.textContent.trim()).not.toBe("");
      expect(style.textContent).not.toContain("@container");
    }
  });

  it("does not tell the author to flip a card that already shows its source", async () => {
    const doc1 = await makeRSDoc(
      makeStandardOps(null, wrap("graph TD\n  A -->"))
    );
    const errors1 = errorFilters.filter("core/diagrams")(doc1);
    expect(errors1[0].hint).toContain("line 2");
    expect(errors1[0].hint).toContain("marked");
    expect(errors1[0].hint).not.toMatch(/flip/i);

    const doc2 = await makeRSDoc(
      makeStandardOps(null, wrap("flowhcart TD\n  A --> B"))
    );
    const errors2 = errorFilters.filter("core/diagrams")(doc2);
    expect(errors2[0].hint).toContain("flowchart");
    expect(errors2[0].hint).not.toMatch(/flip/i);

    const script = `<script>class PeleError extends Error {} window.pele = { PeleError, render() { const e = new PeleError("too big"); e.code = "limit"; e.line = 0; throw e; } };</script>`;
    const doc3 = await makeRSDoc(
      makeStandardOps(null, script + wrap(flowchart))
    );
    const errors3 = errorFilters.filter("core/diagrams")(doc3);
    expect(errors3[0].hint).toBe("The card shows the diagram source.");
    expect(errors3[0].hint).not.toMatch(/flip/i);
  });

  it("shows the failing line inside the card when the source is long", async () => {
    const longBrokenSource = [
      "flowchart TD",
      "  A1 --> A2",
      "  A2 --> A3",
      "  A3 --> A4",
      "  A4 --> A5",
      "  A5 --> A6",
      "  A6 --> A7",
      "  A7 --> A8",
      "  A8 --> A9",
      "  A9 --> A10",
      "  A10 --> A11",
      "  A11 --> A12",
      "  A12 --> A13",
      "  M[unclosed --> N",
      "  N --> O",
    ].join("\n");

    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(longBrokenSource)),
      null,
      "display: block; width: 900px"
    );
    const container = doc.querySelector(".diagram-container");

    expect(container.classList.contains("diagram-container--error"))
      .withContext("premise: diagram failed, rendered as error card")
      .toBeTrue();

    const back = container.querySelector(".diagram-error-source");
    expect(back.scrollHeight)
      .withContext("premise: source is tall enough to make scrollHeight > 200")
      .toBeGreaterThan(200);

    const errLine = container.querySelector(".dg-code--error");
    expect(errLine)
      .withContext("premise: a marked failing line exists")
      .toBeTruthy();

    expect(back.scrollHeight).toBeLessThanOrEqual(back.clientHeight);

    const backRect = back.getBoundingClientRect();
    const errRect = errLine.getBoundingClientRect();
    expect(errRect.top).toBeGreaterThanOrEqual(backRect.top);
    expect(errRect.bottom).toBeLessThanOrEqual(backRect.bottom);
  });

  it("draws an error card as a toolbar and the numbered source, with no flip button and no rendered face", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(`flowchrt LR\n  A --> B`))
    );
    const errorCards = doc.querySelectorAll(".diagram-container--error");
    const allCards = doc.querySelectorAll(".diagram-container");

    expect(errorCards).toHaveSize(1);
    expect(allCards).toHaveSize(1);

    const card = errorCards[0];
    expect(card.getAttribute("role")).toBe("group");

    const header = card.querySelector(".diagramHeader");
    expect(header).not.toBeNull();

    const label = header.querySelector(".diagram-label");
    expect(label).not.toBeNull();
    expect(label.textContent.trim()).toBe("Mermaid");

    const copyBtn = header.querySelector(".respec-button-copy-paste");
    expect(copyBtn).not.toBeNull();

    const sourceGrid = card.querySelector(".diagram-source-grid");
    expect(sourceGrid).not.toBeNull();
    expect(sourceGrid.querySelectorAll(".dg-code").length).toBeGreaterThan(0);

    expect(card.querySelector(".diagram-flip-btn")).toBeNull();
    expect(card.querySelector(".diagram-face--front")).toBeNull();
    expect(card.querySelector(".diagram-error-front")).toBeNull();
    expect(card.classList.contains("diagram-container--flipped")).toBeFalse();
  });

  it("sizes an error card to its content instead of a minimum height", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap("flowchrt LR")),
      null,
      "display: block; width: 800px; height: 600px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container--error");

    const cardHeight = card.getBoundingClientRect().height;
    const fontSize = parseFloat(win.getComputedStyle(card).fontSize);

    expect(cardHeight).toBeLessThan(10 * fontSize);
  });

  it("exports an error card without the flipped or active class", async () => {
    const body = `${wrap("flowchrt LR\n  A --> B")}\n${wrap(flowchart)}`;
    const ops = makeStandardOps(null, body);
    const rsDoc = await makeRSDoc(ops);

    const errorCard = rsDoc.querySelector(".diagram-container--error");
    errorCard.classList.add(
      "diagram-container--flipped",
      "diagram-container--active"
    );

    const drawnCard = rsDoc.querySelector(
      ".diagram-container:not(.diagram-container--error)"
    );
    drawnCard.querySelector(".diagram-flip-btn").click();

    const doc = await getExportedDoc(rsDoc);

    const exportedErrorCard = doc.querySelector(".diagram-container--error");
    expect(exportedErrorCard).toBeTruthy();
    expect(
      exportedErrorCard.classList.contains("diagram-container--error")
    ).toBeTrue();
    expect(
      exportedErrorCard.classList.contains("diagram-container--flipped")
    ).toBeFalse();
    expect(
      exportedErrorCard.classList.contains("diagram-container--active")
    ).toBeFalse();

    const exportedDrawnCard = doc.querySelector(
      ".diagram-container:not(.diagram-container--error)"
    );
    expect(exportedDrawnCard).toBeTruthy();
    expect(
      exportedDrawnCard.classList.contains("diagram-container--flipped")
    ).toBeFalse();
  });

  it("names a card by its label when there is no caption", async () => {
    const body =
      wrap(flowchart, { noCap: true }) +
      wrap("flowchrt LR\n  A --> B", { noCap: true });
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const cards = doc.querySelectorAll(".diagram-container");
    expect(cards).toHaveSize(2);
    expect(cards[0].classList.contains("diagram-container--error")).toBeFalse();
    expect(cards[1].classList.contains("diagram-container--error")).toBeTrue();

    for (const card of cards) {
      const labelledBy = card.getAttribute("aria-labelledby");
      expect(labelledBy).toBeTruthy();
      const label = doc.getElementById(labelledBy);
      expect(label).not.toBeNull();
      expect(label.textContent.trim()).toBe("Mermaid");
    }
  });

  it("lets keyboard users reach the scrollable source", async () => {
    const body = wrap(flowchart) + wrap("flowchrt LR\n  A --> B");
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const cards = doc.querySelectorAll(".diagram-container");
    expect(cards).toHaveSize(2);
    expect(cards[0].classList.contains("diagram-container--error")).toBeFalse();
    expect(cards[1].classList.contains("diagram-container--error")).toBeTrue();

    const backPre = cards[0].querySelector(".diagram-face--back pre");
    expect(backPre).not.toBeNull();
    expect(backPre.getAttribute("tabindex")).toBe("0");

    const errorPre = cards[1].querySelector(".diagram-error-source pre");
    expect(errorPre).not.toBeNull();
    expect(errorPre.getAttribute("tabindex")).toBe("0");
  });

  it("clamps a negative line from the renderer", async () => {
    const source = `graph TD\n  A --> B`;
    const stub = `<script>class PeleError extends Error {} window.pele = { PeleError, render() { const e = new PeleError("boom"); e.line = -3; e.code = "syntax"; throw e; } };</script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, stub + wrap(source)),
      null,
      "display: block; width: 800px"
    );

    const card = doc.querySelector(".diagram-container");
    expect(card).not.toBeNull();
    expect(card.classList).toContain("diagram-container--error");

    const message = card.querySelector(".diagramHeader .diagram-error-message");
    expect(message).not.toBeNull();
    expect(message.textContent.trim().startsWith("Error: ")).toBeTrue();
    expect(message.textContent).toContain("boom");

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors).toHaveSize(1);
    expect(errors[0].hint).not.toContain("line -");
  });

  it("removes animation elements from the renderer's SVG", async () => {
    const animatedSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="10" height="10"><animateTransform attributeName="transform" type="rotate" from="0" to="90" dur="1s"/></rect><path id="p" d="M0 0 L10 10"/><circle r="3"><animateMotion dur="1s"><mpath href="#p"/></animateMotion></circle><discard begin="1s"/></svg>';
    const script = `<script>window.pele = { render() { return { svg: ${JSON.stringify(animatedSvg).replace(/</g, "\\u003c")}, width: 100 }; } };</script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, script + wrap(flowchart))
    );
    const card = doc.querySelector(".diagram-container");
    expect(card).not.toBeNull();
    expect(card.classList.contains("diagram-container--error"))
      .withContext("card should not be an error card")
      .toBeFalse();

    const svgs = card.querySelectorAll(".diagram-face--front svg");
    expect(svgs).toHaveSize(1);
    const svg = svgs[0];

    expect(svg.querySelectorAll("animateTransform")).toHaveSize(0);
    expect(svg.querySelectorAll("animateMotion")).toHaveSize(0);
    expect(svg.querySelectorAll("mpath")).toHaveSize(0);
    expect(svg.querySelectorAll("discard")).toHaveSize(0);

    expect(svg.querySelectorAll("rect")).toHaveSize(1);
    expect(svg.querySelectorAll("path")).toHaveSize(1);
    expect(svg.querySelectorAll("circle")).toHaveSize(1);
  });

  it("draws a drawn card with an even 1px outline on every side", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    expect(card).not.toBeNull();
    expect(card.classList.contains("diagram-container--error")).toBeFalse();

    const style = win.getComputedStyle(card);
    expect(style.borderLeftWidth).toBe("1px");
    expect(style.borderLeftStyle).toBe("solid");
    expect(style.borderLeftColor).not.toBe("rgba(0, 0, 0, 0)");

    expect(style.borderTopWidth).toBe("1px");
    expect(style.borderRightWidth).toBe("1px");
    expect(style.borderBottomWidth).toBe("1px");
    expect(style.borderTopStyle).toBe("solid");
    expect(style.borderRightStyle).toBe("solid");
    expect(style.borderBottomStyle).toBe("solid");

    for (const prop of [
      "borderTopLeftRadius",
      "borderTopRightRadius",
      "borderBottomRightRadius",
      "borderBottomLeftRadius",
    ]) {
      const radius = parseFloat(style[prop]);
      expect(radius).toBeGreaterThanOrEqual(2);
      expect(radius).toBeLessThanOrEqual(8);
    }

    const bodyBg = win.getComputedStyle(doc.body).backgroundColor;
    expect(style.backgroundColor).not.toBe(bodyBg);
    expect(style.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  });

  it("shows a small upper case label only on the source face", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const label = card.querySelector(".diagram-label");
    const header = card.querySelector(".diagram-header") || label.parentElement;
    const buttons = [...card.querySelectorAll("button")];
    const copyBtn = buttons.find(
      btn =>
        btn.classList.contains("respec-button-copy-paste") ||
        /copy/i.test(btn.className) ||
        /copy/i.test(btn.getAttribute("aria-label") || "") ||
        /copy/i.test(btn.title || "") ||
        /copy/i.test(btn.textContent || "")
    );
    const flipBtn =
      buttons.find(
        btn =>
          btn !== copyBtn &&
          (/flip|source|toggle/i.test(btn.className) ||
            btn.hasAttribute("aria-pressed") ||
            /flip|source|code|diagram/i.test(
              btn.getAttribute("aria-label") || ""
            ) ||
            /flip|source|code|diagram/i.test(btn.title || "") ||
            /flip|source|code/i.test(btn.textContent || ""))
      ) || buttons.find(btn => btn !== copyBtn);

    expect(label).not.toBeNull();
    expect(label.textContent.trim()).toBe("Mermaid");
    expect(flipBtn).toBeTruthy();

    const style = win.getComputedStyle(label);
    const bodyFontSize = parseFloat(win.getComputedStyle(doc.body).fontSize);
    expect(parseFloat(style.fontSize)).toBeLessThan(bodyFontSize);
    expect(Number(style.fontWeight)).toBeGreaterThanOrEqual(600);
    expect(style.textTransform).toBe("uppercase");
    expect(parseFloat(style.letterSpacing)).toBeGreaterThan(0);
    expect(style.opacity).toBe("0");

    header.style.transition = "none";
    label.style.transition = "none";
    win.getComputedStyle(label).opacity;

    flipBtn.click();
    expect(win.getComputedStyle(header).opacity).toBe("1");
    expect(win.getComputedStyle(label).opacity).toBe("1");

    const errorDoc = await makeRSDoc(
      makeStandardOps(null, wrap("flowchart TD\n  A --> --> B")),
      null,
      "display: block; width: 900px"
    );
    const errorWin = errorDoc.defaultView;
    const errorCard = errorDoc.querySelector(".diagram-container--error");
    expect(errorCard).not.toBeNull();
    const errorLabel = errorCard.querySelector(".diagram-label");
    expect(errorLabel).not.toBeNull();
    for (
      let el = errorLabel;
      el && errorCard.contains(el);
      el = el.parentElement
    ) {
      expect(errorWin.getComputedStyle(el).opacity).toBe("1");
    }
  });

  it("hides the header UI on a drawn card at rest", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    expect(card).not.toBeNull();
    expect(card.classList.contains("diagram-container--error")).toBe(false);

    const label = card.querySelector(".diagram-label");
    const header = card.querySelector(".diagram-header") || label.parentElement;
    expect(header.contains(label)).toBe(true);
    expect(header.querySelector("button")).not.toBeNull();

    const headerStyle = win.getComputedStyle(header);
    expect(headerStyle.opacity).toBe("0");
    expect(headerStyle.pointerEvents).toBe("none");
  });

  it("reveals the header on focus inside, flipped, active, or copy-state", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const label = card.querySelector(".diagram-label");
    const header = card.querySelector(".diagram-header") || label.parentElement;
    const buttons = [...card.querySelectorAll("button")];
    const copyBtn = buttons.find(
      btn =>
        btn.classList.contains("respec-button-copy-paste") ||
        /copy/i.test(btn.className) ||
        /copy/i.test(btn.getAttribute("aria-label") || "") ||
        /copy/i.test(btn.title || "") ||
        /copy/i.test(btn.textContent || "")
    );
    const flipBtn =
      buttons.find(
        btn =>
          btn !== copyBtn &&
          (/flip|source|toggle/i.test(btn.className) ||
            btn.hasAttribute("aria-pressed") ||
            /flip|source|code|diagram/i.test(
              btn.getAttribute("aria-label") || ""
            ) ||
            /flip|source|code|diagram/i.test(btn.title || "") ||
            /flip|source|code/i.test(btn.textContent || ""))
      ) || buttons.find(btn => btn !== copyBtn);

    expect(copyBtn).toBeTruthy();
    expect(flipBtn).toBeTruthy();

    header.style.transition = "none";
    expect(win.getComputedStyle(header).opacity).toBe("0");

    // Firefox matches :focus-within only in a focused window, which a headless
    // test frame does not get. Chrome covers this branch.
    win.focus();
    flipBtn.focus();
    expect(doc.activeElement).toBe(flipBtn);
    if (doc.hasFocus()) {
      expect(win.getComputedStyle(header).opacity).toBe("1");
    }
    flipBtn.blur();
    expect(win.getComputedStyle(header).opacity).toBe("0");

    card.classList.add("diagram-container--flipped");
    expect(win.getComputedStyle(header).opacity).toBe("1");
    card.classList.remove("diagram-container--flipped");
    expect(win.getComputedStyle(header).opacity).toBe("0");

    card.classList.add("diagram-container--active");
    expect(win.getComputedStyle(header).opacity).toBe("1");
    card.classList.remove("diagram-container--active");
    expect(win.getComputedStyle(header).opacity).toBe("0");

    copyBtn.setAttribute("data-copy-state", "copied");
    expect(win.getComputedStyle(header).opacity).toBe("1");
    copyBtn.removeAttribute("data-copy-state");
    expect(win.getComputedStyle(header).opacity).toBe("0");
  });

  it("shows the Mermaid label only when the card is flipped", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const label = card.querySelector(".diagram-label");
    const header = card.querySelector(".diagram-header") || label.parentElement;
    const buttons = [...card.querySelectorAll("button")];
    const copyBtn = buttons.find(
      btn =>
        btn.classList.contains("respec-button-copy-paste") ||
        /copy/i.test(btn.className) ||
        /copy/i.test(btn.getAttribute("aria-label") || "") ||
        /copy/i.test(btn.title || "") ||
        /copy/i.test(btn.textContent || "")
    );
    const flipBtn =
      buttons.find(
        btn =>
          btn !== copyBtn &&
          (/flip|source|toggle/i.test(btn.className) ||
            btn.hasAttribute("aria-pressed") ||
            /flip|source|code|diagram/i.test(
              btn.getAttribute("aria-label") || ""
            ) ||
            /flip|source|code|diagram/i.test(btn.title || "") ||
            /flip|source|code/i.test(btn.textContent || ""))
      ) || buttons.find(btn => btn !== copyBtn);

    header.style.transition = "none";
    label.style.transition = "none";
    expect(win.getComputedStyle(label).opacity).toBe("0");

    win.focus();
    flipBtn.focus();
    if (doc.hasFocus()) {
      expect(win.getComputedStyle(header).opacity).toBe("1");
    }
    expect(win.getComputedStyle(label).opacity).toBe("0");
    flipBtn.blur();

    card.classList.add("diagram-container--active");
    expect(win.getComputedStyle(header).opacity).toBe("1");
    expect(win.getComputedStyle(label).opacity).toBe("0");
    card.classList.remove("diagram-container--active");

    copyBtn.setAttribute("data-copy-state", "copied");
    expect(win.getComputedStyle(header).opacity).toBe("1");
    expect(win.getComputedStyle(label).opacity).toBe("0");
    copyBtn.removeAttribute("data-copy-state");

    card.classList.add("diagram-container--flipped");
    expect(win.getComputedStyle(header).opacity).toBe("1");
    expect(win.getComputedStyle(label).opacity).toBe("1");
    card.classList.remove("diagram-container--flipped");
    expect(win.getComputedStyle(label).opacity).toBe("0");
  });

  it("floats the header over the figure without adding height to the card", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const label = card.querySelector(".diagram-label");
    const header = card.querySelector(".diagram-header") || label.parentElement;
    const flip = card.querySelector(".diagram-flip");

    expect(flip).not.toBeNull();
    expect(win.getComputedStyle(header).position).toBe("absolute");
    expect(header.getBoundingClientRect().height).toBeGreaterThan(0);

    const cardStyle = win.getComputedStyle(card);
    const borderTop = parseFloat(cardStyle.borderTopWidth);
    const borderBottom = parseFloat(cardStyle.borderBottomWidth);
    const expectedHeight =
      flip.getBoundingClientRect().height + borderTop + borderBottom;
    expect(card.getBoundingClientRect().height).toBeCloseTo(expectedHeight, 0);
  });

  it("gives the drawing equal non-zero vertical padding", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const flip = card.querySelector(".diagram-flip");
    expect(flip).not.toBeNull();

    const flipStyle = win.getComputedStyle(flip);
    const paddingTop = parseFloat(flipStyle.paddingTop);
    const paddingBottom = parseFloat(flipStyle.paddingBottom);
    expect(paddingTop).toBeGreaterThan(0);
    expect(paddingBottom).toBeGreaterThan(0);
    expect(paddingTop).toBe(paddingBottom);
  });

  it("keeps the error card header in normal flow and always visible", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap("flowchart TD\n  A --> --> B")),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container--error");
    expect(card).not.toBeNull();

    const label = card.querySelector(".diagram-label");
    const header = card.querySelector(".diagram-header") || label.parentElement;
    const headerStyle = win.getComputedStyle(header);
    expect(headerStyle.opacity).toBe("1");
    expect(headerStyle.position).not.toBe("absolute");

    const errorBody = [...card.children].find(
      el => el !== header && el.textContent.trim().length > 0
    );
    expect(errorBody).toBeTruthy();
    const errorBodyStyle = win.getComputedStyle(errorBody);
    expect(errorBodyStyle.display).not.toBe("none");
    expect(errorBodyStyle.visibility).toBe("visible");
    expect(parseFloat(errorBodyStyle.opacity)).toBe(1);
    expect(errorBody.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      header.getBoundingClientRect().bottom - 1
    );
  });

  it("sets light and dark color-scheme on copy and flip buttons", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const buttons = [...card.querySelectorAll("button")];
    const copyBtn = buttons.find(
      btn =>
        btn.classList.contains("respec-button-copy-paste") ||
        /copy/i.test(btn.className) ||
        /copy/i.test(btn.getAttribute("aria-label") || "") ||
        /copy/i.test(btn.title || "") ||
        /copy/i.test(btn.textContent || "")
    );
    const flipBtn =
      buttons.find(
        btn =>
          btn !== copyBtn &&
          (/flip|source|toggle/i.test(btn.className) ||
            btn.hasAttribute("aria-pressed") ||
            /flip|source|code|diagram/i.test(
              btn.getAttribute("aria-label") || ""
            ) ||
            /flip|source|code|diagram/i.test(btn.title || "") ||
            /flip|source|code/i.test(btn.textContent || ""))
      ) || buttons.find(btn => btn !== copyBtn);

    expect(copyBtn).toBeTruthy();
    expect(flipBtn).toBeTruthy();

    for (const btn of [copyBtn, flipBtn]) {
      const colorScheme = win.getComputedStyle(btn).colorScheme;
      expect(colorScheme).toContain("light");
      expect(colorScheme).toContain("dark");
    }
  });

  it("keeps copy button border color unchanged and removes background image on hover and focus", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const copyBtn = [...card.querySelectorAll("button")].find(
      btn =>
        btn.classList.contains("respec-button-copy-paste") ||
        /copy/i.test(btn.className) ||
        /copy/i.test(btn.getAttribute("aria-label") || "") ||
        /copy/i.test(btn.title || "") ||
        /copy/i.test(btn.textContent || "")
    );
    expect(copyBtn).toBeTruthy();

    copyBtn.style.transition = "none";
    const restDrawnBorder =
      win.getComputedStyle(copyBtn).borderInlineStartColor;

    copyBtn.classList.add("selected");
    const selectedDrawnStyle = win.getComputedStyle(copyBtn);
    expect(selectedDrawnStyle.borderInlineStartColor).toBe(restDrawnBorder);
    expect(selectedDrawnStyle.backgroundImage).toBe("none");

    copyBtn.classList.remove("selected");
    win.focus();
    copyBtn.focus();
    const focusedDrawnStyle = win.getComputedStyle(copyBtn);
    expect(focusedDrawnStyle.borderInlineStartColor).toBe(restDrawnBorder);
    expect(focusedDrawnStyle.backgroundImage).toBe("none");

    const errorDoc = await makeRSDoc(
      makeStandardOps(null, wrap("flowchart TD\n  A --> --> B")),
      null,
      "display: block; width: 900px"
    );
    const errorWin = errorDoc.defaultView;
    const errorCard = errorDoc.querySelector(".diagram-container--error");
    expect(errorCard).not.toBeNull();
    const errorButtons = [...errorCard.querySelectorAll("button")];
    const errorCopyBtn =
      errorButtons.find(
        btn =>
          btn.classList.contains("respec-button-copy-paste") ||
          /copy/i.test(btn.className) ||
          /copy/i.test(btn.getAttribute("aria-label") || "") ||
          /copy/i.test(btn.title || "") ||
          /copy/i.test(btn.textContent || "")
      ) || (errorButtons.length === 1 ? errorButtons[0] : null);
    expect(errorCopyBtn).toBeTruthy();

    errorCopyBtn.style.transition = "none";
    const restErrorBorder =
      errorWin.getComputedStyle(errorCopyBtn).borderTopColor;

    errorCopyBtn.classList.add("selected");
    const selectedErrorStyle = errorWin.getComputedStyle(errorCopyBtn);
    expect(selectedErrorStyle.borderTopColor).toBe(restErrorBorder);
    expect(selectedErrorStyle.backgroundImage).toBe("none");

    errorCopyBtn.classList.remove("selected");
    errorWin.focus();
    errorCopyBtn.focus();
    const focusedErrorStyle = errorWin.getComputedStyle(errorCopyBtn);
    expect(focusedErrorStyle.borderTopColor).toBe(restErrorBorder);
    expect(focusedErrorStyle.backgroundImage).toBe("none");
  });

  it("puts the toolbar in a rounded outlined box at the top right of the card", async () => {
    const tallFlowchart = `flowchart TD\n  A[One] --> B[Two]\n  B --> C[Three]\n  C --> D[Four]\n  D --> E[Five]`;
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(tallFlowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const buttons = [...card.querySelectorAll("button")];
    expect(buttons.length).toBeGreaterThanOrEqual(2);

    let toolbar = buttons[0].parentElement;
    while (toolbar && toolbar !== card && !toolbar.contains(buttons[1])) {
      toolbar = toolbar.parentElement;
    }
    expect(toolbar).not.toBeNull();
    expect(toolbar).not.toBe(card);

    const style = win.getComputedStyle(toolbar);
    expect(style.borderTopWidth).toBe("1px");
    expect(style.borderRightWidth).toBe("1px");
    expect(style.borderBottomWidth).toBe("1px");
    expect(style.borderLeftWidth).toBe("1px");
    expect(style.borderTopStyle).toBe("solid");
    expect(style.borderRightStyle).toBe("solid");
    expect(style.borderBottomStyle).toBe("solid");
    expect(style.borderLeftStyle).toBe("solid");

    for (const prop of [
      "borderTopLeftRadius",
      "borderTopRightRadius",
      "borderBottomRightRadius",
      "borderBottomLeftRadius",
    ]) {
      expect(parseFloat(style[prop])).toBeGreaterThan(0);
    }

    const probe = doc.createElement("div");
    probe.style.backgroundColor = "var(--pele-bg, white)";
    doc.body.append(probe);
    const pageBg = win.getComputedStyle(probe).backgroundColor;
    probe.remove();
    expect(style.backgroundColor).toBe(pageBg);

    const cardRect = card.getBoundingClientRect();
    const toolbarRect = toolbar.getBoundingClientRect();
    expect(toolbarRect.width).toBeGreaterThan(0);
    expect(toolbarRect.height).toBeGreaterThan(0);
    expect(toolbarRect.left).toBeGreaterThanOrEqual(
      cardRect.left + cardRect.width / 2
    );
    expect(toolbarRect.right).toBeLessThanOrEqual(cardRect.right);
    expect(toolbarRect.top).toBeGreaterThanOrEqual(cardRect.top);
    expect(toolbarRect.bottom).toBeLessThanOrEqual(
      cardRect.top + cardRect.height / 5
    );

    expect(style.opacity).toBe("0");

    card.classList.add("diagram-container--active");
    void win.getComputedStyle(toolbar).opacity;
    for (const anim of toolbar.getAnimations()) {
      if (anim instanceof win.CSSTransition) {
        anim.finish();
      }
    }
    expect(win.getComputedStyle(toolbar).opacity).toBe("1");
  });

  it("draws an error card with a thick left bar in the error color", async () => {
    const broken = "graph TD\n  A -->";
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(broken)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container--error");
    expect(card).not.toBeNull();

    const errorBorderVar = win
      .getComputedStyle(doc.documentElement)
      .getPropertyValue("--diagram-error-border")
      .trim();
    expect(errorBorderVar).not.toBe("");

    const probe = doc.createElement("div");
    probe.style.color = errorBorderVar;
    doc.body.appendChild(probe);
    const expectedColor = win.getComputedStyle(probe).color;
    probe.remove();

    const style = win.getComputedStyle(card);
    expect(parseFloat(style.borderLeftWidth)).toBeGreaterThanOrEqual(6);
    expect(style.borderLeftStyle).toBe("solid");
    expect(style.borderLeftColor).toBe(expectedColor);

    expect(style.borderTopWidth).toBe("1px");
    expect(style.borderRightWidth).toBe("1px");
    expect(style.borderBottomWidth).toBe("1px");
    expect(style.borderTopStyle).toBe("solid");
    expect(style.borderRightStyle).toBe("solid");
    expect(style.borderBottomStyle).toBe("solid");
  });

  it("shows the error message in the error card header, next to the label", async () => {
    const unknownType = "flowchrt LR\n  A --> B";
    const syntaxError = "flowchart LR\n  A[One --> B\n  B --> C";
    const body =
      wrap(unknownType, { figId: "fig-err-unknown" }) +
      wrap(syntaxError, { figId: "fig-err-syntax" });
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;

    for (const id of ["fig-err-unknown", "fig-err-syntax"]) {
      const card = doc.querySelector(`#${id} .diagram-container--error`);
      expect(card).not.toBeNull();

      const label = card.querySelector(".diagram-label");
      const message = card.querySelector(".diagram-error-message");
      expect(label).not.toBeNull();
      expect(message).not.toBeNull();
      expect(label.textContent.trim()).toBe("Mermaid");
      expect(
        Number(win.getComputedStyle(label).fontWeight)
      ).toBeGreaterThanOrEqual(600);

      const msgText = message.textContent.trim();
      expect(msgText.startsWith("Error: ")).toBeTrue();
      expect(msgText.length).toBeGreaterThan("Error: ".length);

      const buttons = [...card.querySelectorAll("button")].filter(
        btn => win.getComputedStyle(btn).display !== "none" && !btn.hidden
      );
      const copyButton =
        buttons.find(btn =>
          /copy/i.test(
            btn.getAttribute("aria-label") ||
              btn.title ||
              btn.textContent ||
              btn.className
          )
        ) || buttons[0];
      expect(copyButton).toBeDefined();

      let header = label.parentElement;
      while (
        header &&
        header !== card &&
        !(header.contains(message) && header.contains(copyButton))
      ) {
        header = header.parentElement;
      }
      expect(header).not.toBeNull();
      expect(header).not.toBe(card);

      const labelRect = label.getBoundingClientRect();
      const messageRect = message.getBoundingClientRect();
      const copyRect = copyButton.getBoundingClientRect();
      expect(messageRect.left).toBeGreaterThanOrEqual(labelRect.right - 1);
      expect(copyRect.left).toBeGreaterThanOrEqual(messageRect.right - 1);
      expect(labelRect.top).toBeLessThan(messageRect.bottom);
      expect(messageRect.top).toBeLessThan(labelRect.bottom);
      expect(copyRect.top).toBeLessThan(messageRect.bottom);
      expect(messageRect.top).toBeLessThan(copyRect.bottom);

      const toolbar =
        card.querySelector(".diagramHeader") || copyButton.parentElement;
      expect(win.getComputedStyle(toolbar).opacity).toBe("1");
      for (
        let el = copyButton.parentElement;
        el && card.contains(el);
        el = el.parentElement
      ) {
        expect(win.getComputedStyle(el).opacity).toBe("1");
      }
    }
  });

  it("keeps the error message out of the numbered source", async () => {
    const unknownType = "flowchrt LR\n  A --> B";
    const syntaxError = "flowchart LR\n  A[One --> B\n  B --> C";
    const body =
      wrap(unknownType, { figId: "fig-src-unknown" }) +
      wrap(syntaxError, { figId: "fig-src-syntax" });
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "display: block; width: 900px"
    );

    const unknownCard = doc.querySelector(
      "#fig-src-unknown .diagram-container--error"
    );
    const syntaxCard = doc.querySelector(
      "#fig-src-syntax .diagram-container--error"
    );
    expect(unknownCard).not.toBeNull();
    expect(syntaxCard).not.toBeNull();

    expect(unknownCard.querySelector(".dg-code--hint")).toBeNull();
    expect(syntaxCard.querySelector(".dg-code--hint")).toBeNull();
    expect(syntaxCard.querySelector(".dg-code--error")).not.toBeNull();
  });

  it("keeps the card label and the error message readable on light and dark pages", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function toRgba(color) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "rgba(0, 0, 0, 0)";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    }

    function composite(fg, bg) {
      const a = fg.a;
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: 1,
      };
    }

    function relativeLuminance({ r, g, b }) {
      const linearize = channel => {
        const srgb = channel / 255;
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
      };
      return (
        0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
      );
    }

    function contrastRatio(fg, bg) {
      const l1 = relativeLuminance(fg);
      const l2 = relativeLuminance(bg);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    }

    const failing = "flowchrt LR\n  A --> B";
    // A real dark page also changes the issue colors (measured with the W3C
    // dark stylesheet), so the error card is set up the same way here.
    const pages = [
      {
        name: "light",
        text: "#1f1f1f",
        bg: "#ffffff",
        issueBg: "#fbe9e9",
        issueText: "#831616",
      },
      {
        name: "dark",
        text: "#eeeeee",
        bg: "#111111",
        issueBg: "rgba(255, 255, 255, 0.05)",
        issueText: "#e87d7d",
      },
    ];

    for (const { name, text, bg, issueBg, issueText } of pages) {
      const style = `<style>:root:root { --text: ${text}; --bg: ${bg}; --issue-bg: ${issueBg}; --issueheading-text: ${issueText}; }</style>`;
      const body =
        style +
        wrap(flowchart, { figId: "fig-drawn" }) +
        wrap(failing, { figId: "fig-error" });
      const doc = await makeRSDoc(
        makeStandardOps(null, body),
        null,
        "display: block; width: 900px"
      );
      const view = doc.defaultView;
      const pageBg = toRgba(bg);

      const drawnCard = doc.querySelector("#fig-drawn .diagram-container");
      const errorCard = doc.querySelector(
        "#fig-error .diagram-container--error"
      );
      expect(drawnCard).withContext(`${name} page: drawn card`).not.toBeNull();
      expect(errorCard).withContext(`${name} page: error card`).not.toBeNull();
      // The drawn card shows its label only on the source face.
      drawnCard.classList.add("diagram-container--flipped");
      drawnCard.querySelector(".diagram-label").style.transition = "none";

      const checks = [
        {
          description: "drawn card label",
          card: drawnCard,
          el: drawnCard.querySelector(".diagram-label"),
        },
        {
          description: "error card label",
          card: errorCard,
          el: errorCard.querySelector(".diagram-label"),
        },
        {
          description: "error card message",
          card: errorCard,
          el: errorCard.querySelector(".diagram-error-message"),
        },
      ];

      for (const { description, card, el } of checks) {
        expect(el).withContext(`${name} page: ${description}`).not.toBeNull();

        const rawCardBg = toRgba(view.getComputedStyle(card).backgroundColor);
        const cardBg =
          rawCardBg.a < 1 ? composite(rawCardBg, pageBg) : rawCardBg;

        const textStyle = view.getComputedStyle(el);
        const rawFg = toRgba(textStyle.color);
        const fg = composite(
          { ...rawFg, a: rawFg.a * parseFloat(textStyle.opacity) },
          cardBg
        );

        const ratio = contrastRatio(fg, cardBg);
        expect(ratio)
          .withContext(`${name} page: ${description} contrast`)
          .toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("centers the copy icon in its button on drawn and error cards", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart) + wrap("flowchrt LR\n  A --> B")),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const drawnCard = doc.querySelector(
      ".diagram-container:not(.diagram-container--error)"
    );
    const errorCard = doc.querySelector(".diagram-container--error");

    drawnCard.classList.add("diagram-container--active");
    await new Promise(resolve => win.requestAnimationFrame(resolve));

    const buttons = [
      drawnCard.querySelector(".diagram-toolbar .respec-button-copy-paste"),
      errorCard.querySelector(".diagramHeader .respec-button-copy-paste"),
    ];

    for (const button of buttons) {
      const copyIcon = button.querySelector("svg:not(.respec-copy-check)");
      const checkIcon = button.querySelector("svg.respec-copy-check");

      const buttonRect = button.getBoundingClientRect();
      const copyRect = copyIcon.getBoundingClientRect();
      const checkRect = checkIcon.getBoundingClientRect();

      expect(copyRect.width).toBeGreaterThan(0);
      expect(checkRect.width).toBeGreaterThan(0);

      const buttonCenter = (buttonRect.left + buttonRect.right) / 2;
      const copyCenter = (copyRect.left + copyRect.right) / 2;
      expect(Math.abs(copyCenter - buttonCenter)).toBeLessThanOrEqual(1.5);

      expect(checkRect.left).toBeLessThan(copyRect.right);
      expect(copyRect.left).toBeLessThan(checkRect.right);
    }
  });

  it("matches the measured design colors and bar widths on a light page", async () => {
    const broken = "flowchart LR\n  A[One --> B\n  B --> C";
    // Pin the page colors, so the machine's dark or light appearance does not
    // change what the W3C stylesheet defines.
    const lightPage =
      "<style>:root:root { --text: #1f1f1f; --bg: #ffffff; --logo-bg: #1a5e9a; --issue-border: #e05252; --issue-bg: #fbe9e9; --issueheading-text: #831616; }</style>";
    const doc = await makeRSDoc(
      makeStandardOps(null, `${lightPage}${wrap(flowchart)}\n${wrap(broken)}`),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;

    const drawnCard = doc.querySelector(
      ".diagram-container:not(.diagram-container--error)"
    );
    const errorCard = doc.querySelector(".diagram-container--error");
    expect(drawnCard).withContext("drawn card").not.toBeNull();
    expect(errorCard).withContext("error card").not.toBeNull();

    drawnCard.classList.add("diagram-container--active");
    await new Promise(resolve => win.requestAnimationFrame(resolve));

    const drawnLabel = drawnCard.querySelector(".diagram-label");
    const drawnToolbar = drawnCard.querySelector(".diagram-toolbar");
    const errorHeader = errorCard.querySelector(".diagramHeader");
    const errorLabel = errorCard.querySelector(".diagram-label");
    const errorMessage = errorCard.querySelector(".diagram-error-message");
    const errorSource = errorCard.querySelector(".diagram-error-source");
    const failingRow = errorCard.querySelector(".dg-code--error");

    expect(drawnLabel).withContext("drawn card label").not.toBeNull();
    expect(drawnToolbar).withContext("drawn card toolbar").not.toBeNull();
    expect(errorHeader).withContext("error card header").not.toBeNull();
    expect(errorLabel).withContext("error card label").not.toBeNull();
    expect(errorMessage).withContext("error card message").not.toBeNull();
    expect(errorSource).withContext("error card source pane").not.toBeNull();
    expect(failingRow).withContext("failing row").not.toBeNull();

    const TOLERANCE = 14;
    const canvas = doc.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function resolveRgb(cssColor) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "rgba(0, 0, 0, 0)";
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      if (ctx.getImageData(0, 0, 1, 1).data[3] === 0) {
        return null;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    }

    function hexToRgb(hex) {
      const clean = hex.replace(/^#/, "");
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
      ];
    }

    function expectColorNear(
      actualCssColor,
      expectedHex,
      label,
      tolerance = TOLERANCE
    ) {
      const actual = resolveRgb(actualCssColor);
      expect(actual)
        .withContext(`${label}: could not resolve "${actualCssColor}"`)
        .not.toBeNull();
      if (!actual) return;
      const expected = hexToRgb(expectedHex);
      ["red", "green", "blue"].forEach((channel, i) => {
        expect(Math.abs(actual[i] - expected[i]))
          .withContext(
            `${label} (${channel}): expected ${expectedHex} (${expected.join(",")}) ±${tolerance}, got ${actualCssColor} (${actual.join(",")})`
          )
          .toBeLessThanOrEqual(tolerance);
      });
    }

    const drawnCardStyle = win.getComputedStyle(drawnCard);
    const drawnLabelStyle = win.getComputedStyle(drawnLabel);
    const drawnToolbarStyle = win.getComputedStyle(drawnToolbar);
    const errorCardStyle = win.getComputedStyle(errorCard);
    const errorLabelStyle = win.getComputedStyle(errorLabel);
    const errorMessageStyle = win.getComputedStyle(errorMessage);
    const errorSourceStyle = win.getComputedStyle(errorSource);
    const failingRowStyle = win.getComputedStyle(failingRow);

    expectColorNear(
      drawnCardStyle.borderLeftColor,
      "#497fb9",
      "drawn card border-left"
    );
    expectColorNear(
      drawnCardStyle.borderTopColor,
      "#497fb9",
      "drawn card border-top"
    );
    expectColorNear(
      drawnCardStyle.backgroundColor,
      "#f1f6fd",
      "drawn card background",
      6
    );
    expectColorNear(drawnLabelStyle.color, "#1e4e86", "drawn card label color");
    expectColorNear(
      drawnToolbarStyle.borderTopColor,
      "#b9cde3",
      "drawn toolbar border"
    );

    for (const side of ["Left", "Right", "Bottom"]) {
      expect(drawnCardStyle[`border${side}Width`])
        .withContext(`drawn card border-${side.toLowerCase()}-width`)
        .toBe("1px");
    }
    expect(drawnCardStyle.borderTopWidth)
      .withContext("drawn card border-top-width")
      .toBe("1px");

    expectColorNear(
      errorCardStyle.borderLeftColor,
      "#e05252",
      "error card border-left"
    );
    expect(parseFloat(errorCardStyle.borderLeftWidth))
      .withContext("error card border-left-width")
      .toBeGreaterThanOrEqual(8);
    expect(errorCardStyle.borderTopWidth)
      .withContext("error card border-top-width")
      .toBe("1px");

    expectColorNear(
      errorCardStyle.backgroundColor,
      "#fbe8e9",
      "error header band (the card background behind the header)"
    );
    // Sid's label is his page's near-black text; here the page text is the
    // pinned #1f1f1f, so the label must be that color, not Sid's exact tint.
    expectColorNear(
      errorLabelStyle.color,
      "#1f1f1f",
      'error label ("Mermaid") color is the page text color'
    );
    // Sid's message is #9b1c1c; the page's issue heading color (pinned to
    // #831616 above, which Sid's failing-line number also uses) is a close dark red.
    expectColorNear(
      errorMessageStyle.color,
      "#831616",
      "error message color is the page's issue heading color"
    );
    expectColorNear(
      errorSourceStyle.backgroundColor,
      "#fafafa",
      "error source pane background",
      6
    );
    expectColorNear(
      failingRowStyle.backgroundColor,
      "#f8d9d9",
      "failing row background"
    );
  });

  it("wraps a long error message instead of clipping it", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(
        null,
        wrap("flowchart TD\n  M[unclosed --> N\n  N --> O")
      ),
      null,
      "display: block; width: 360px"
    );

    const card = doc.querySelector(".diagram-container");
    const message = card.querySelector(".diagramHeader .diagram-error-message");
    expect(message)
      .withContext("premise: error message element exists")
      .toBeTruthy();
    expect(message.textContent.trim().startsWith("Error: ")).toBeTrue();
    expect(message.textContent.length)
      .withContext("premise: text content is longer than 60 characters")
      .toBeGreaterThan(60);

    const win = doc.defaultView;
    const style = win.getComputedStyle(message);
    const parsedLineHeight = parseFloat(style.lineHeight);
    const lineHeight = Number.isFinite(parsedLineHeight)
      ? parsedLineHeight
      : parseFloat(style.fontSize) * 1.2;
    expect(lineHeight)
      .withContext("premise: positive line-height")
      .toBeGreaterThan(0);

    const cardRect = card.getBoundingClientRect();
    const messageRect = message.getBoundingClientRect();

    expect(messageRect.right).toBeLessThanOrEqual(cardRect.right);
    expect(messageRect.height).toBeGreaterThan(lineHeight * 1.5);
  });

  it("removes script, event handlers, foreignObject and script URLs from the renderer's SVG", async () => {
    const evilSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="window.__ran = 6"><script>window.__ran = 1</script><g onclick="window.__ran = 2"></g><a href="javascript:window.__ran = 3"><text>A</text></a><a xlink:href="javascript:window.__ran = 4"></a><a href="data:text/html,x"></a><foreignObject><div xmlns="http://www.w3.org/1999/xhtml" onmouseover="window.__ran = 5">x</div></foreignObject><a href="https://example.com/ok"><text>B</text></a></svg>';
    const script = `<script>window.pele = { render() { return { svg: ${JSON.stringify(evilSvg).replace(/</g, "\\u003c")}, width: 200 }; } };</script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, script + wrap(flowchart))
    );
    const card = doc.querySelector(".diagram-container");

    expect(card.classList.contains("diagram-container--error"))
      .withContext("card should not be an error card")
      .toBeFalse();

    const svgs = card.querySelectorAll(".diagram-face--front svg");
    expect(svgs).toHaveSize(1);
    const svg = svgs[0];

    expect(svg.querySelectorAll("script")).toHaveSize(0);
    expect(svg.querySelectorAll("foreignObject")).toHaveSize(0);

    const allElements = [svg, ...svg.querySelectorAll("*")];
    for (const el of allElements) {
      for (const attr of el.attributes) {
        expect(attr.name.toLowerCase().startsWith("on")).toBeFalse();
        if (attr.name === "href" || attr.name === "xlink:href") {
          const val = attr.value.trim().toLowerCase();
          expect(val.startsWith("javascript:")).toBeFalse();
          expect(val.startsWith("data:")).toBeFalse();
        }
      }
    }

    const safeLinks = svg.querySelectorAll("a");
    let foundSafe = false;
    for (const link of safeLinks) {
      const href = link.getAttribute("href") || link.getAttribute("xlink:href");
      if (href === "https://example.com/ok") {
        foundSafe = true;
      }
    }
    expect(foundSafe).toBeTrue();

    expect(doc.defaultView.__ran).toBeUndefined();
  });

  it("removes obfuscated and namespaced script content from the renderer's SVG", async () => {
    const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:foo="http://www.w3.org/1999/xlink" xmlns:svg="http://www.w3.org/2000/svg">
      <a href="java&#x09;script:window.__ran = 1"><text>A</text></a>
      <a href="&#x0A; JaVaScRiPt:window.__ran = 2"><text>B</text></a>
      <a foo:href="javascript:window.__ran = 3"><text>C</text></a>
      <a xlink:href="data:text/html,x"><text>D</text></a>
      <svg:script>window.__ran = 4</svg:script>
      <animate href="#t" attributeName="href" values="javascript:window.__ran = 5"/>
      <set href="#t" attributeName="href" to="javascript:window.__ran = 6"/>
      <a id="t" href="https://example.com/ok"><text>E</text></a>
    </svg>`;
    const safeSvg = JSON.stringify(rawSvg).replace(/</g, "\\u003c");
    const script = `<script>window.pele = { render() { return { svg: ${safeSvg}, width: 200 }; } };</script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, script + wrap(flowchart))
    );

    const card = doc.querySelector(".diagram-container");
    expect(card.classList.contains("diagram-container--error"))
      .withContext("the card is not an error card")
      .toBeFalse();

    const svgs = card.querySelectorAll(".diagram-face--front svg");
    expect(svgs.length)
      .withContext(".diagram-face--front holds exactly one SVG")
      .toBe(1);

    const svg = svgs[0];
    const allElements = [svg, ...svg.querySelectorAll("*")];
    const prohibitedLocalNames = ["script", "animate", "set", "foreignObject"];

    for (const el of allElements) {
      expect(prohibitedLocalNames).not.toContain(el.localName);
      for (const attr of el.attributes) {
        expect(attr.localName.toLowerCase().startsWith("on")).toBeFalse();
        if (attr.localName === "href") {
          const cleanVal = [...attr.value]
            .filter(ch => ch.charCodeAt(0) > 32)
            .join("")
            .toLowerCase();
          expect(cleanVal.startsWith("javascript:")).toBeFalse();
          expect(cleanVal.startsWith("data:")).toBeFalse();
        }
      }
    }

    const anchors = svg.querySelectorAll("a");
    expect(anchors.length).toBe(5);

    let hrefCount = 0;
    let hasSafeHref = false;
    for (const a of anchors) {
      for (const attr of a.attributes) {
        if (attr.localName === "href") {
          hrefCount++;
          if (attr.value === "https://example.com/ok") {
            hasSafeHref = true;
          }
        }
      }
    }

    expect(hrefCount).toBe(1);
    expect(hasSafeHref).toBeTrue();
    expect(doc.defaultView.__ran).toBeUndefined();
  });

  it("shows a card's toolbar after a touch tap and hides the others", async () => {
    const bodyHtml =
      wrap(flowchart, { figId: "fig-a" }) + wrap(flowchart, { figId: "fig-b" });
    const doc = await makeRSDoc(
      makeStandardOps(null, bodyHtml),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const cardA = doc
      .getElementById("fig-a")
      .querySelector(".diagram-container");
    const toolbarA = cardA.querySelector(".diagram-toolbar");
    const cardB = doc
      .getElementById("fig-b")
      .querySelector(".diagram-container");
    const toolbarB = cardB.querySelector(".diagram-toolbar");

    expect(cardA.classList.contains("diagram-container--active"))
      .withContext("premise: A not active")
      .toBeFalse();
    expect(win.getComputedStyle(toolbarA).pointerEvents)
      .withContext("premise: A none")
      .toBe("none");
    expect(cardB.classList.contains("diagram-container--active"))
      .withContext("premise: B not active")
      .toBeFalse();
    expect(win.getComputedStyle(toolbarB).pointerEvents)
      .withContext("premise: B none")
      .toBe("none");

    cardA.querySelector(".diagram-face--front").dispatchEvent(
      new win.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );

    expect(cardA.classList.contains("diagram-container--active")).toBeTrue();
    expect(win.getComputedStyle(toolbarA).pointerEvents).toBe("auto");
    expect(cardB.classList.contains("diagram-container--active")).toBeFalse();
    expect(win.getComputedStyle(toolbarB).pointerEvents).toBe("none");

    cardB.querySelector(".diagram-face--front").dispatchEvent(
      new win.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );

    expect(cardB.classList.contains("diagram-container--active")).toBeTrue();
    expect(win.getComputedStyle(toolbarB).pointerEvents).toBe("auto");
    expect(cardA.classList.contains("diagram-container--active")).toBeFalse();
    expect(win.getComputedStyle(toolbarA).pointerEvents).toBe("none");
  });

  it("hides the toolbar when a touch lands outside every card", async () => {
    const bodyHtml = `${wrap(flowchart)}<p id="outside">text</p>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, bodyHtml),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const toolbar = card.querySelector(".diagram-toolbar");
    const outside = doc.getElementById("outside");

    card.querySelector(".diagram-face--front").dispatchEvent(
      new win.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );
    expect(card.classList.contains("diagram-container--active"))
      .withContext("premise: card activated")
      .toBeTrue();
    expect(win.getComputedStyle(toolbar).pointerEvents)
      .withContext("premise: toolbar auto")
      .toBe("auto");

    outside.dispatchEvent(
      new win.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );

    expect(card.classList.contains("diagram-container--active")).toBeFalse();
    expect(win.getComputedStyle(toolbar).pointerEvents).toBe("none");
  });

  it("a mouse press clears an active card elsewhere but never activates a card", async () => {
    const body =
      wrap(flowchart, { figId: "fig-a" }) + wrap(flowchart, { figId: "fig-b" });
    const doc = await makeRSDoc(
      makeStandardOps(null, body),
      null,
      "display: block; width: 800px"
    );
    const cardA = doc
      .getElementById("fig-a")
      .querySelector(".diagram-container");
    const cardB = doc
      .getElementById("fig-b")
      .querySelector(".diagram-container");

    cardA.dispatchEvent(
      new doc.defaultView.PointerEvent("pointerdown", {
        pointerType: "mouse",
        bubbles: true,
      })
    );
    expect(cardA.classList).not.toContain("diagram-container--active");

    cardA.dispatchEvent(
      new doc.defaultView.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );
    expect(cardA.classList)
      .withContext("card A should be active after touch tap")
      .toContain("diagram-container--active");
    cardB.dispatchEvent(
      new doc.defaultView.PointerEvent("pointerdown", {
        pointerType: "mouse",
        bubbles: true,
      })
    );
    expect(cardA.classList).not.toContain("diagram-container--active");
    expect(cardB.classList).not.toContain("diagram-container--active");

    cardA.dispatchEvent(
      new doc.defaultView.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );
    expect(cardA.classList)
      .withContext("card A should be active again after touch tap")
      .toContain("diagram-container--active");
    cardA.querySelector(".diagram-face--front").dispatchEvent(
      new doc.defaultView.PointerEvent("pointerdown", {
        pointerType: "mouse",
        bubbles: true,
      })
    );
    expect(cardA.classList).toContain("diagram-container--active");
  });

  it("activates a card on pen pointerdown", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");

    card.querySelector(".diagram-face--front").dispatchEvent(
      new win.PointerEvent("pointerdown", {
        pointerType: "pen",
        bubbles: true,
      })
    );
    expect(card.classList.contains("diagram-container--active")).toBeTrue();
  });

  it("always shows the toolbar of an error card", async () => {
    const brokenDiagram = `graph TD\n  A -->`;
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(brokenDiagram)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const toolbar = card.querySelector(".diagramHeader");

    expect(card.classList.contains("diagram-container--error")).toBeTrue();
    expect(win.getComputedStyle(toolbar).pointerEvents).toBe("auto");
  });

  it("saves no active state and keeps the tap script working in the saved copy", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 900px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");

    card.querySelector(".diagram-face--front").dispatchEvent(
      new win.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );
    expect(card.classList.contains("diagram-container--active"))
      .withContext("premise: card activated in live doc")
      .toBeTrue();

    const savedDoc = await getExportedDoc(doc);
    const savedWin = savedDoc.defaultView;
    const savedCard = savedDoc.querySelector(".diagram-container");

    expect(
      savedCard.classList.contains("diagram-container--active")
    ).toBeFalse();

    savedCard.querySelector(".diagram-face--front").dispatchEvent(
      new savedWin.PointerEvent("pointerdown", {
        pointerType: "touch",
        bubbles: true,
      })
    );
    expect(
      savedCard.classList.contains("diagram-container--active")
    ).toBeTrue();
  });

  it("removes elements outside the SVG namespace and style elements from the renderer's SVG", async () => {
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><iframe xmlns="http://www.w3.org/1999/xhtml" srcdoc="&lt;script&gt;parent.__ran = 1&lt;/script&gt;"/><object xmlns="http://www.w3.org/1999/xhtml" data="javascript:parent.__ran = 2"/><embed xmlns="http://www.w3.org/1999/xhtml" src="javascript:parent.__ran = 3"/><style>*{display:none}</style><div xmlns="http://www.w3.org/1999/xhtml">x</div><g class="keep"><text>ok</text></g></svg>`;
    const safeStr = JSON.stringify(svgStr).replace(/</g, "\\u003c");
    const stub = `<script>window.pele = { render() { return { svg: ${safeStr}, width: 200 }; } };</script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, stub + wrap(flowchart)),
      null,
      "display: block; width: 800px"
    );

    const card = doc.querySelector(".diagram-container");
    expect(card.classList)
      .withContext("not an error card")
      .not.toContain("diagram-container--error");
    const frontSvgs = card.querySelectorAll(".diagram-face--front svg");
    expect(frontSvgs.length).withContext("exactly one SVG").toBe(1);

    const svg = frontSvgs[0];
    const localNames = Array.from(svg.querySelectorAll("*")).map(
      el => el.localName
    );
    expect(localNames).not.toContain("iframe");
    expect(localNames).not.toContain("object");
    expect(localNames).not.toContain("embed");
    expect(localNames).not.toContain("style");
    expect(localNames).not.toContain("div");
    expect(doc.querySelectorAll("iframe").length).toBe(0);
    expect(doc.defaultView.__ran).toBeUndefined();
    expect(svg.querySelector("g.keep")).not.toBeNull();
  });

  it("reports an error and leaves the pre when the renderer's SVG is malformed after a correct start", async () => {
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg"><text>a & b</text></svg>`;
    const safeStr = JSON.stringify(svgStr).replace(/</g, "\\u003c");
    const stub = `<script>window.pele = { render() { return { svg: ${safeStr}, width: 200 }; } };</script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, stub + wrap(flowchart)),
      null,
      "display: block; width: 800px"
    );

    expect(doc.querySelector(".diagram-container")).toBeNull();
    const pre = doc.querySelector("pre.mermaid");
    expect(pre).not.toBeNull();

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors.length).toBe(1);
    expect(errors[0].message).toMatch(/^Could not draw a diagram/);
    expect(errors[0].elements[0]).toBe(pre);
    expect(errors[0].cause.message).toContain("did not return valid SVG");
  });

  it("marks the last source line when the renderer reports a line past the end", async () => {
    const source = `graph TD\n  A --> B`;
    const stub = `<script>class PeleError extends Error {} window.pele = { PeleError, render() { const e = new PeleError("boom"); e.line = 9; e.code = "syntax"; throw e; } };</script>`;
    const doc = await makeRSDoc(
      makeStandardOps(null, stub + wrap(source)),
      null,
      "display: block; width: 800px"
    );

    const card = doc.querySelector(".diagram-container");
    expect(card.classList).toContain("diagram-container--error");

    const errorGutter = card.querySelector(".dg-gutter--error");
    expect(errorGutter.textContent.trim()).toBe("2");

    const message = card.querySelector(".diagramHeader .diagram-error-message");
    expect(message).not.toBeNull();
    expect(message.textContent.trim().startsWith("Error: ")).toBeTrue();
    expect(message.textContent).toContain("boom");

    const errors = errorFilters.filter("core/diagrams")(doc);
    expect(errors.length).toBe(1);
    expect(errors[0].hint).toContain("line 2");
  });

  it("keeps good cards and error cards inside their figures", async () => {
    const bodyHtml =
      wrap("flowchart LR\n  X --> Y") + wrap("graph TD\n  A -->");
    const doc = await makeRSDoc(
      makeStandardOps(null, bodyHtml),
      null,
      "display: block; width: 360px"
    );

    const errorCards = doc.querySelectorAll(".diagram-container--error");
    expect(errorCards.length).withContext("has one error card").toBe(1);

    const goodCards = doc.querySelectorAll(
      ".diagram-container:not(.diagram-container--error)"
    );
    expect(goodCards.length).withContext("has one other card").toBe(1);

    const allCards = doc.querySelectorAll(".diagram-container");
    for (const card of allCards) {
      const figure = card.closest("figure");
      const style = doc.defaultView.getComputedStyle(figure);
      const paddingLeft = parseFloat(style.paddingLeft);
      const paddingRight = parseFloat(style.paddingRight);
      const contentWidth = figure.clientWidth - paddingLeft - paddingRight;

      expect(card.getBoundingClientRect().width).toBeLessThanOrEqual(
        contentWidth + 0.5
      );
    }
  });

  it("keeps a diagram's toolbar showing while its copy is confirmed", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px"
    );
    const toolbar = doc.querySelector(".diagram-toolbar");
    const copyBtn = doc.querySelector("button.respec-button-copy-paste");

    expect(doc.defaultView.getComputedStyle(toolbar).pointerEvents)
      .withContext("toolbar pointer-events is none before copy")
      .toBe("none");

    Object.defineProperty(doc.defaultView.navigator, "clipboard", {
      value: { writeText: () => Promise.resolve() },
      configurable: true,
    });

    copyBtn.click();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(copyBtn.dataset.copyState).toBe("copied");
    expect(doc.defaultView.getComputedStyle(toolbar).pointerEvents).toBe(
      "auto"
    );
  });

  it("keeps a diagram's toolbar showing while a refused copy is reported", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px"
    );
    const toolbar = doc.querySelector(".diagram-toolbar");
    const copyBtn = doc.querySelector("button.respec-button-copy-paste");

    expect(doc.defaultView.getComputedStyle(toolbar).pointerEvents)
      .withContext("toolbar pointer-events is none before copy")
      .toBe("none");

    Object.defineProperty(doc.defaultView.navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("refused")) },
      configurable: true,
    });
    spyOn(doc.defaultView.console, "warn");

    copyBtn.click();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(copyBtn.dataset.copyState).toBe("failed");
    expect(doc.defaultView.getComputedStyle(toolbar).pointerEvents).toBe(
      "auto"
    );
  });

  it("places the copy button right after the flip button in the toolbar", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px"
    );
    const flipBtn = doc.querySelector("button.diagram-flip-btn");
    const copyBtn = doc.querySelector("button.respec-button-copy-paste");

    const flipRect = flipBtn.getBoundingClientRect();
    const copyRect = copyBtn.getBoundingClientRect();

    expect(Math.abs(copyRect.left - flipRect.right)).toBeLessThanOrEqual(2);
    expect(Math.abs(copyRect.top - flipRect.top)).toBeLessThanOrEqual(1);
  });

  it("does not stamp SVG anchors lacking an href attribute with class respec-offending-element", async () => {
    const text = `flowchart TD\n  A["javascript:alert(1)"]:::internal-link --> B[End]`;
    const doc = await makeRSDoc(makeStandardOps({ xref: false }, wrap(text)));
    const anchor = doc.querySelector("svg a.internal-link");

    expect(anchor).toBeTruthy();
    expect(anchor.hasAttribute("href")).toBe(false);
    expect(anchor.classList).not.toContain("respec-offending-element");
  });

  it("omits drawn and errored diagrams with removeOnSave or remove from the exported document while keeping drawn and errored diagrams without removal classes", async () => {
    const body = `
      <pre id="drawn-kept" class="mermaid">${flowchart}</pre>
      <pre id="failed-kept" class="mermaid">invalid diagram</pre>
      <pre id="drawn-save" class="mermaid removeOnSave">${flowchart}</pre>
      <pre id="failed-save" class="mermaid removeOnSave">invalid diagram</pre>
      <pre id="drawn-remove" class="mermaid remove">${flowchart}</pre>
      <pre id="failed-remove" class="mermaid remove">invalid diagram</pre>
    `;
    const rsDoc = await makeRSDoc(makeStandardOps(null, body));

    const drawnKept = rsDoc.getElementById("drawn-kept");
    expect(drawnKept).toBeTruthy();
    expect(drawnKept.classList).toContain("diagram-container");
    expect(drawnKept.classList).not.toContain("diagram-container--error");
    expect(drawnKept.querySelector("svg")).toBeTruthy();

    const failedKept = rsDoc.getElementById("failed-kept");
    expect(failedKept).toBeTruthy();
    expect(failedKept.classList).toContain("diagram-container--error");

    const drawnSave = rsDoc.getElementById("drawn-save");
    expect(drawnSave).toBeTruthy();
    expect(drawnSave.classList).toContain("diagram-container");
    expect(drawnSave.classList).not.toContain("diagram-container--error");
    expect(drawnSave.querySelector("svg")).toBeTruthy();

    const failedSave = rsDoc.getElementById("failed-save");
    expect(failedSave).toBeTruthy();
    expect(failedSave.classList).toContain("diagram-container--error");

    const doc = await getExportedDoc(rsDoc);

    expect(doc.getElementById("drawn-save")).toBeNull();
    expect(doc.getElementById("failed-save")).toBeNull();
    expect(doc.getElementById("drawn-remove")).toBeNull();
    expect(doc.getElementById("failed-remove")).toBeNull();
    expect(doc.getElementById("drawn-kept")).toBeTruthy();
    expect(doc.getElementById("failed-kept")).toBeTruthy();
  });

  it("removes diagrams with class remove from the live document while keeping diagrams with class removeOnSave", async () => {
    const body = `
      <pre id="drawn-save" class="mermaid removeOnSave">${flowchart}</pre>
      <pre id="failed-save" class="mermaid removeOnSave">invalid diagram</pre>
      <pre id="drawn-remove" class="mermaid remove">${flowchart}</pre>
      <pre id="failed-remove" class="mermaid remove">invalid diagram</pre>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));

    expect(doc.getElementById("drawn-remove")).toBeNull();
    expect(doc.getElementById("failed-remove")).toBeNull();
    expect(doc.getElementById("drawn-save")).toBeTruthy();
    expect(doc.getElementById("failed-save")).toBeTruthy();
  });

  it("copies lang, dir, style, title, data-custom, and aria-label attributes from pre onto drawn and error cards", async () => {
    const body = `
      <figure>
        <pre id="drawn-card" class="mermaid" lang="fr" dir="ltr" style="color: red;" title="Diagram title" data-custom="drawn-val" aria-label="Diagram label">${flowchart}</pre>
        <figcaption>Caption</figcaption>
      </figure>
      <figure>
        <pre id="failed-card" class="mermaid" lang="fr" dir="ltr" style="color: red;" title="Diagram title" data-custom="failed-val" aria-label="Diagram label">invalid diagram</pre>
        <figcaption>Caption</figcaption>
      </figure>
    `;
    const rsDoc = await makeRSDoc(makeStandardOps(null, body));

    const drawnCard = rsDoc.getElementById("drawn-card");
    expect(drawnCard).toBeTruthy();
    expect(drawnCard.classList).toContain("diagram-container");
    expect(drawnCard.classList).not.toContain("diagram-container--error");
    expect(drawnCard.querySelector("svg")).toBeTruthy();

    const failedCard = rsDoc.getElementById("failed-card");
    expect(failedCard).toBeTruthy();
    expect(failedCard.classList).toContain("diagram-container--error");

    expect(drawnCard.getAttribute("lang")).toBe("fr");
    expect(drawnCard.getAttribute("dir")).toBe("ltr");
    expect(drawnCard.getAttribute("style")).toBe("color: red;");
    expect(drawnCard.getAttribute("title")).toBe("Diagram title");
    expect(drawnCard.getAttribute("data-custom")).toBe("drawn-val");
    expect(drawnCard.getAttribute("aria-label")).toBe("Diagram label");

    expect(failedCard.getAttribute("lang")).toBe("fr");
    expect(failedCard.getAttribute("dir")).toBe("ltr");
    expect(failedCard.getAttribute("style")).toBe("color: red;");
    expect(failedCard.getAttribute("title")).toBe("Diagram title");
    expect(failedCard.getAttribute("data-custom")).toBe("failed-val");
    expect(failedCard.getAttribute("aria-label")).toBe("Diagram label");
  });

  it("preserves card role and aria-labelledby over pre attributes on drawn and error cards", async () => {
    const body = `
      <figure>
        <pre id="drawn-card" class="mermaid" role="region" aria-labelledby="custom-label">${flowchart}</pre>
        <figcaption>Caption</figcaption>
      </figure>
      <figure>
        <pre id="failed-card" class="mermaid" role="region" aria-labelledby="custom-label">invalid diagram</pre>
        <figcaption>Caption</figcaption>
      </figure>
    `;
    const rsDoc = await makeRSDoc(makeStandardOps(null, body));

    const drawnCard = rsDoc.getElementById("drawn-card");
    expect(drawnCard).toBeTruthy();
    expect(drawnCard.classList).toContain("diagram-container");
    expect(drawnCard.classList).not.toContain("diagram-container--error");
    expect(drawnCard.querySelector("svg")).toBeTruthy();

    const failedCard = rsDoc.getElementById("failed-card");
    expect(failedCard).toBeTruthy();
    expect(failedCard.classList).toContain("diagram-container--error");

    const drawnCaption = drawnCard
      .closest("figure")
      .querySelector("figcaption");
    expect(drawnCaption.id).toBeTruthy();
    expect(drawnCard.getAttribute("role")).toBe("group");
    expect(drawnCard.getAttribute("aria-labelledby")).toBe(drawnCaption.id);

    const failedCaption = failedCard
      .closest("figure")
      .querySelector("figcaption");
    expect(failedCaption.id).toBeTruthy();
    expect(failedCard.getAttribute("role")).toBe("group");
    expect(failedCard.getAttribute("aria-labelledby")).toBe(failedCaption.id);
  });

  it("copies classes from pre onto drawn and error cards except mermaid", async () => {
    const body = `
      <figure>
        <pre id="drawn-card" class="mermaid custom-class extra-class">${flowchart}</pre>
        <figcaption>Caption</figcaption>
      </figure>
      <figure>
        <pre id="failed-card" class="mermaid custom-class extra-class">invalid diagram</pre>
        <figcaption>Caption</figcaption>
      </figure>
    `;
    const rsDoc = await makeRSDoc(makeStandardOps(null, body));

    const drawnCard = rsDoc.getElementById("drawn-card");
    expect(drawnCard).toBeTruthy();
    expect(drawnCard.classList).toContain("diagram-container");
    expect(drawnCard.classList).not.toContain("diagram-container--error");
    expect(drawnCard.querySelector("svg")).toBeTruthy();

    const failedCard = rsDoc.getElementById("failed-card");
    expect(failedCard).toBeTruthy();
    expect(failedCard.classList).toContain("diagram-container--error");

    expect([...drawnCard.classList].sort()).toEqual([
      "custom-class",
      "diagram-container",
      "extra-class",
    ]);

    expect(failedCard.classList).toContain("diagram-container");
    expect(failedCard.classList).toContain("diagram-container--error");
    expect(failedCard.classList).toContain("custom-class");
    expect(failedCard.classList).toContain("extra-class");
    expect(failedCard.classList).not.toContain("mermaid");
  });

  it("has an opacity transition longer than 0s on each face when the browser has not asked for reduced motion", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px; height: 600px"
    );
    const card = doc.querySelector(".diagram-container");
    const front = doc.querySelector(".diagram-face--front");
    const back = doc.querySelector(".diagram-face--back");

    expect(card).not.toBeNull();
    expect(front).not.toBeNull();
    expect(back).not.toBeNull();

    const win = doc.defaultView;
    const reducedMotion = win.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const getOpacityDuration = el => {
      const style = win.getComputedStyle(el);
      const props = style.transitionProperty.split(",").map(p => p.trim());
      const durations = style.transitionDuration
        .split(",")
        .map(d => parseFloat(d) || 0);
      const opacityIndex = props.indexOf("opacity");
      if (opacityIndex !== -1) {
        return durations[opacityIndex % durations.length];
      }
      const allIndex = props.indexOf("all");
      if (allIndex !== -1) {
        return durations[allIndex % durations.length];
      }
      return 0;
    };

    if (!reducedMotion) {
      expect(getOpacityDuration(front)).toBeGreaterThan(0);
      expect(getOpacityDuration(back)).toBeGreaterThan(0);
    }
  });

  it("has a prefers-reduced-motion rule in the stylesheet setting transition-property to none on .diagram-face", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px; height: 600px"
    );

    let found = false;
    for (const sheet of doc.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      if (!rules) continue;

      for (const rule of rules) {
        if (
          rule.conditionText &&
          rule.conditionText.includes("prefers-reduced-motion") &&
          rule.conditionText.includes("reduce")
        ) {
          let childRules;
          try {
            childRules = rule.cssRules;
          } catch {
            continue;
          }
          if (!childRules) continue;

          for (const childRule of childRules) {
            if (
              childRule.selectorText &&
              childRule.selectorText.includes(".diagram-face")
            ) {
              const prop =
                childRule.style.transitionProperty ||
                childRule.style.getPropertyValue("transition-property");
              if (prop === "none") {
                found = true;
                break;
              }
            }
          }
        }
        if (found) break;
      }
      if (found) break;
    }

    expect(found).toBe(true);
  });

  it("runs opacity transitions on the faces after a click, ends with the back face showing, and returns after a second click", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px; height: 600px"
    );
    const card = doc.querySelector(".diagram-container");
    const flipBtn = doc.querySelector(".diagram-flip-btn");
    const front = doc.querySelector(".diagram-face--front");
    const back = doc.querySelector(".diagram-face--back");

    expect(card).not.toBeNull();
    expect(flipBtn).not.toBeNull();
    expect(front).not.toBeNull();
    expect(back).not.toBeNull();

    const win = doc.defaultView;
    const reducedMotion = win.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    expect(win.getComputedStyle(front).opacity).toBe("1");
    expect(win.getComputedStyle(back).opacity).toBe("0");

    flipBtn.click();
    win.getComputedStyle(front).opacity;
    win.getComputedStyle(back).opacity;

    if (!reducedMotion) {
      expect(
        front.getAnimations().some(animation => {
          const duration = animation.effect?.getComputedTiming().duration;
          return (
            animation.transitionProperty === "opacity" &&
            duration > 0 &&
            duration <= 1000
          );
        })
      ).toBe(true);
      expect(
        back.getAnimations().some(animation => {
          const duration = animation.effect?.getComputedTiming().duration;
          return (
            animation.transitionProperty === "opacity" &&
            duration > 0 &&
            duration <= 1000
          );
        })
      ).toBe(true);
    }

    const flipStart = Date.now();
    while (Date.now() - flipStart < 2000) {
      if (
        win.getComputedStyle(front).opacity === "0" &&
        win.getComputedStyle(back).opacity === "1"
      ) {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    expect(win.getComputedStyle(front).opacity).toBe("0");
    expect(win.getComputedStyle(back).opacity).toBe("1");

    flipBtn.click();
    const unflipStart = Date.now();
    while (Date.now() - unflipStart < 2000) {
      if (
        win.getComputedStyle(front).opacity === "1" &&
        win.getComputedStyle(back).opacity === "0"
      ) {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    expect(win.getComputedStyle(front).opacity).toBe("1");
    expect(win.getComputedStyle(back).opacity).toBe("0");
  });

  it("maintains a computed transform of none on diagram-flip and back face when unflipped and flipped", async () => {
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(flowchart)),
      null,
      "display: block; width: 800px; height: 600px"
    );
    const card = doc.querySelector(".diagram-container");
    const flipBtn = doc.querySelector(".diagram-flip-btn");
    const flip = doc.querySelector(".diagram-flip");
    const front = doc.querySelector(".diagram-face--front");
    const back = doc.querySelector(".diagram-face--back");

    expect(card).not.toBeNull();
    expect(flipBtn).not.toBeNull();
    expect(flip).not.toBeNull();
    expect(front).not.toBeNull();
    expect(back).not.toBeNull();

    const win = doc.defaultView;

    expect(win.getComputedStyle(flip).transform).toBe("none");
    expect(win.getComputedStyle(back).transform).toBe("none");

    flipBtn.click();
    const flipStart = Date.now();
    while (Date.now() - flipStart < 2000) {
      if (win.getComputedStyle(back).opacity === "1") {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    expect(win.getComputedStyle(back).opacity).toBe("1");
    expect(win.getComputedStyle(flip).transform).toBe("none");
    expect(win.getComputedStyle(back).transform).toBe("none");

    flipBtn.click();
    const unflipStart = Date.now();
    while (Date.now() - unflipStart < 2000) {
      if (win.getComputedStyle(front).opacity === "1") {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    expect(win.getComputedStyle(front).opacity).toBe("1");
    expect(win.getComputedStyle(flip).transform).toBe("none");
    expect(win.getComputedStyle(back).transform).toBe("none");
  });

  it("routes pointer events to the front face and link when not flipped or flipped back, and to the back face when flipped", async () => {
    const diagramSource = `flowchart TD\n  A[Start] --> B[End]\n  click A "https://example.com/start"`;
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(diagramSource)),
      null,
      "display: block; width: 800px; height: 600px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const flipBtn = doc.querySelector(".diagram-flip-btn");
    const front = doc.querySelector(".diagram-face--front");
    const back = doc.querySelector(".diagram-face--back");
    const link = card ? card.querySelector("a[href]") : null;

    expect(card).not.toBeNull();
    expect(flipBtn).not.toBeNull();
    expect(front).not.toBeNull();
    expect(back).not.toBeNull();
    expect(link).not.toBeNull();

    card.scrollIntoView();
    await new Promise(resolve => win.requestAnimationFrame(resolve));
    await new Promise(resolve => win.requestAnimationFrame(resolve));

    // 1. Not flipped
    const frontRect = front.getBoundingClientRect();
    const frontTarget = doc.elementFromPoint(
      frontRect.left + frontRect.width / 2,
      frontRect.top + frontRect.height / 2
    );
    expect(front.contains(frontTarget)).toBe(true);

    const linkRect = link.getBoundingClientRect();
    const linkTarget = doc.elementFromPoint(
      linkRect.left + linkRect.width / 2,
      linkRect.top + linkRect.height / 2
    );
    expect(link.contains(linkTarget)).toBe(true);

    // 2. Flipped
    flipBtn.click();
    await new Promise(resolve => setTimeout(resolve, 1000));
    await new Promise(resolve => win.requestAnimationFrame(resolve));
    await new Promise(resolve => win.requestAnimationFrame(resolve));

    const backRect = back.getBoundingClientRect();
    const backTarget = doc.elementFromPoint(
      backRect.left + backRect.width / 2,
      backRect.top + backRect.height / 2
    );
    expect(back.contains(backTarget)).toBe(true);

    // 3. Flipped back again
    flipBtn.click();
    await new Promise(resolve => setTimeout(resolve, 1000));
    await new Promise(resolve => win.requestAnimationFrame(resolve));
    await new Promise(resolve => win.requestAnimationFrame(resolve));

    const frontRectAgain = front.getBoundingClientRect();
    const frontTargetAgain = doc.elementFromPoint(
      frontRectAgain.left + frontRectAgain.width / 2,
      frontRectAgain.top + frontRectAgain.height / 2
    );
    expect(front.contains(frontTargetAgain)).toBe(true);

    const linkRectAgain = link.getBoundingClientRect();
    const linkTargetAgain = doc.elementFromPoint(
      linkRectAgain.left + linkRectAgain.width / 2,
      linkRectAgain.top + linkRectAgain.height / 2
    );
    expect(link.contains(linkTargetAgain)).toBe(true);
  });

  it("the hidden source face stays off the pointer even when it is not inert", async () => {
    const diagramSource = `flowchart TD\n  A[Start] --> B[End]\n  click A "https://example.com/start"`;
    const doc = await makeRSDoc(
      makeStandardOps(null, wrap(diagramSource)),
      null,
      "display: block; width: 800px; height: 600px"
    );
    const win = doc.defaultView;
    const card = doc.querySelector(".diagram-container");
    const front = doc.querySelector(".diagram-face--front");
    const back = doc.querySelector(".diagram-face--back");
    const link = card ? card.querySelector("a[href]") : null;

    expect(card).not.toBeNull();
    expect(front).not.toBeNull();
    expect(back).not.toBeNull();
    expect(link).not.toBeNull();

    card.scrollIntoView();
    await new Promise(resolve => win.requestAnimationFrame(resolve));
    await new Promise(resolve => win.requestAnimationFrame(resolve));

    back.inert = false;

    const frontRect = front.getBoundingClientRect();
    const frontTarget = doc.elementFromPoint(
      frontRect.left + frontRect.width / 2,
      frontRect.top + frontRect.height / 2
    );
    expect(front.contains(frontTarget)).toBe(true);

    const linkRect = link.getBoundingClientRect();
    const linkTarget = doc.elementFromPoint(
      linkRect.left + linkRect.width / 2,
      linkRect.top + linkRect.height / 2
    );
    expect(link.contains(linkTarget)).toBe(true);
  });

  it("passes the document body's font family to the renderer for every diagram", async () => {
    const minSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>';
    const script = `<script>window.__calls = []; window.pele = { render(source, options) { window.__calls.push(options); return { svg: ${JSON.stringify(minSvg).replace(/</g, "\\u003c")}, width: 200 }; } };</script>`;
    const bodyContent = `
      ${script}
      <div id="mono-container" style="font-family: monospace;">
        ${wrap(flowchart)}
      </div>
      ${wrap(flowchart)}
    `;

    const doc = await makeRSDoc(
      makeStandardOps(null, bodyContent),
      null,
      "display: block; width: 800px; height: 600px"
    );

    const monoContainer = doc.getElementById("mono-container");
    const monoFont = doc.defaultView.getComputedStyle(monoContainer).fontFamily;
    const bodyFont = doc.defaultView.getComputedStyle(doc.body).fontFamily;
    expect(monoFont).not.toBe(bodyFont);

    const calls = doc.defaultView.__calls;
    expect(calls.length).toBeGreaterThanOrEqual(2);

    const firstFontFamily = calls[0].fontFamily;
    for (const call of calls) {
      expect(call.fontFamily).toBe(firstFontFamily);
    }

    expect(firstFontFamily).toBe(
      doc.defaultView.getComputedStyle(doc.body).fontFamily
    );
  });
});
