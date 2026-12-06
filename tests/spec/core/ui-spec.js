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
      ui.error({ message: "test" });
      doc.getElementById("respec-pill-error").click();
      return doc;
    }

    function measure(doc, dir) {
      const [start, end] =
        dir === "rtl" ? ["Right", "Left"] : ["Left", "Right"];
      const style = selector =>
        doc.defaultView.getComputedStyle(doc.querySelector(selector));
      const px = (selector, property) => parseFloat(style(selector)[property]);
      const pill = doc.getElementById("respec-pill").getBoundingClientRect();
      const width = doc.documentElement.clientWidth;
      return {
        width,
        pillEndGap: dir === "rtl" ? pill.left : width - pill.right,
        uiEnd: px("#respec-ui", end.toLowerCase()),
        modalStart: px(".respec-modal", start.toLowerCase()),
        closeMarginStart: px(".close-button", `margin${start}`),
        closeMarginEnd: px(".close-button", `margin${end}`),
        infoMarginStart: px(".respec-info-button", `margin${start}`),
        infoMarginEnd: px(".respec-info-button", `margin${end}`),
        itemPaddingStart: px(".respec-error-list > li", `padding${start}`),
        itemPaddingEnd: px(".respec-error-list > li", `padding${end}`),
        iconPaddingStart: px(".respec-cmd-icon", `padding${start}`),
        iconPaddingEnd: px(".respec-cmd-icon", `padding${end}`),
      };
    }

    for (const dir of ["ltr", "rtl"]) {
      it(`places the pill, modal and spacing by inline direction when dir is ${dir}`, async () => {
        const m = measure(await makeUiDoc({ dir }), dir);
        expect(m.uiEnd).toBe(20);
        expect(m.pillEndGap).toBe(20);
        expect(m.modalStart).toBeCloseTo(m.width * 0.2, 0);
        expect(m.closeMarginStart).toBe(5);
        expect(m.closeMarginEnd).toBe(0);
        expect(m.infoMarginEnd).toBeGreaterThan(0);
        expect(m.infoMarginStart).toBe(0);
        expect(m.itemPaddingStart).toBeGreaterThan(m.itemPaddingEnd);
        expect(m.iconPaddingEnd).toBeGreaterThan(0);
        expect(m.iconPaddingStart).toBe(0);
      });
    }
  });
});
