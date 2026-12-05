"use strict";

import { flushIframes, makeRSDoc, makeStandardOps } from "../SpecHelper.js";
import { seedGroupCache } from "../respec-cache-helper.js";

describe("Core - UI", () => {
  afterAll(flushIframes);
  beforeAll(seedGroupCache);

  it("shows and hides the UI", async () => {
    const doc = await makeRSDoc(makeStandardOps());
    const ui = doc.defaultView.respecUI;
    const pillContainer = doc.getElementById("respec-ui");
    ui.show();
    // showing it doesn't change it from showing
    expect(pillContainer.hidden).toBe(false);
    ui.hide();
    expect(pillContainer.hidden).toBe(true);
    ui.show();
    expect(pillContainer.hidden).toBe(false);
  });

  it("hides the UI when document is clicked", async () => {
    const doc = await makeRSDoc(makeStandardOps(), null, "display: block");
    const menu = doc.getElementById("respec-menu");
    expect(window.getComputedStyle(menu).display).toBe("none");
    doc.getElementById("respec-pill").click();
    // spin the event loop
    await new Promise(resolve => setTimeout(resolve));
    expect(window.getComputedStyle(menu).display).toBe("block");
    doc.body.click();
    // spin the event loop
    await new Promise(resolve => setTimeout(resolve));
    expect(window.getComputedStyle(menu).display).toBe("none");
  });

  it("labels the modal close button for assistive technology", async () => {
    const doc = await makeRSDoc(makeStandardOps());
    doc.defaultView.respecUI.freshModal(
      "Test",
      doc.createTextNode("content"),
      doc.createElement("button")
    );
    const closeButton = doc.querySelector(".respec-modal .close-button");
    expect(closeButton.getAttribute("aria-label")).toBe("Close");
  });

  it("shows errors", async () => {
    const doc = await makeRSDoc(makeStandardOps({ group: "webapps" }));
    const ui = doc.defaultView.respecUI;

    expect(doc.getElementById("respec-pill-error")).toBeNull();

    ui.error("test 1");
    const button = doc.getElementById("respec-pill-error");

    expect(button).toBeTruthy();
    expect(button.textContent).toBe("1");
    expect(button.getAttribute("aria-label")).toBe("1 ReSpec Error");

    ui.error("test 2");
    expect(button.textContent).toBe("2");
    expect(button.getAttribute("aria-label")).toBe("2 ReSpec Errors");
  });

  it("shows warnings", async () => {
    const doc = await makeRSDoc(makeStandardOps());
    const ui = doc.defaultView.respecUI;

    expect(doc.getElementById("respec-pill-warning")).toBeNull();

    ui.warning("test 1");
    const button = doc.getElementById("respec-pill-warning");

    expect(button).toBeTruthy();
    expect(button.textContent).toBe("1");
    expect(button.getAttribute("aria-label")).toBe("1 ReSpec Warning");

    ui.warning("test 2");
    expect(button.textContent).toBe("2");
    expect(button.getAttribute("aria-label")).toBe("2 ReSpec Warnings");
  });

  describe("right-to-left documents", () => {
    async function makeUiDoc(htmlAttrs) {
      const ops = { ...makeStandardOps(), htmlAttrs };
      const doc = await makeRSDoc(ops, null, "display: block");
      const ui = doc.defaultView.respecUI;
      ui.show();
      ui.freshModal(
        "Test",
        doc.createTextNode("content"),
        doc.createElement("button")
      );
      return doc;
    }

    function measure(doc) {
      const style = selector =>
        doc.defaultView.getComputedStyle(doc.querySelector(selector));
      const pill = doc.getElementById("respec-pill").getBoundingClientRect();
      return {
        width: doc.documentElement.clientWidth,
        pillCenter: pill.left + pill.width / 2,
        uiLeft: parseFloat(style("#respec-ui").left),
        uiRight: parseFloat(style("#respec-ui").right),
        modalLeft: parseFloat(style(".respec-modal").left),
        modalRight: parseFloat(style(".respec-modal").right),
        closeMarginLeft: parseFloat(style(".close-button").marginLeft),
        closeMarginRight: parseFloat(style(".close-button").marginRight),
      };
    }

    it("mirrors the pill and modal when html has lang=ar dir=rtl", async () => {
      const doc = await makeUiDoc({ lang: "ar", dir: "rtl" });
      const m = measure(doc);
      expect(m.uiLeft).toBe(20);
      expect(m.pillCenter).toBeLessThan(m.width / 2);
      expect(m.modalRight).toBeCloseTo(m.width * 0.2, 0);
      expect(m.closeMarginRight).toBe(5);
      expect(m.closeMarginLeft).toBe(0);
    });

    it("keeps the pill and modal unmirrored when dir is ltr", async () => {
      const doc = await makeUiDoc({ lang: "en", dir: "ltr" });
      const m = measure(doc);
      expect(m.uiRight).toBe(20);
      expect(m.pillCenter).toBeGreaterThan(m.width / 2);
      expect(m.modalLeft).toBeCloseTo(m.width * 0.2, 0);
      expect(m.closeMarginLeft).toBe(5);
      expect(m.closeMarginRight).toBe(0);
    });
  });
});
