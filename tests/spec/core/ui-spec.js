"use strict";

import { flushIframes, makeRSDoc, makeStandardOps } from "../SpecHelper.js";
import { seedGroupCache } from "../respec-cache-helper.js";

describe("Core - UI", () => {
  afterAll(flushIframes);
  beforeAll(seedGroupCache);

  /**
   * @param {EventTarget} target
   * @param {Document} doc
   * @param {string} key
   */
  function pressKey(target, doc, key) {
    target.dispatchEvent(
      new doc.defaultView.KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      })
    );
  }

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

  it("resets aria-expanded when menu is closed by outside click", async () => {
    const doc = await makeRSDoc(makeStandardOps(), null, "display: block");
    const pill = doc.getElementById("respec-pill");
    const menu = doc.getElementById("respec-menu");
    pill.click();
    await new Promise(resolve => setTimeout(resolve));
    expect(menu.hidden).toBe(false);
    expect(pill.getAttribute("aria-expanded")).toBe("true");
    doc.body.click();
    await new Promise(resolve => setTimeout(resolve));
    expect(menu.hidden).toBe(true);
    expect(pill.getAttribute("aria-expanded")).toBe("false");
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

  describe("keyboard navigation", () => {
    async function openMenu() {
      const doc = await makeRSDoc(makeStandardOps(), null, "display: block");
      const menu = doc.getElementById("respec-menu");
      const pill = doc.getElementById("respec-pill");
      pill.click();
      await new Promise(resolve => setTimeout(resolve));
      const buttons = [...menu.querySelectorAll("button:not([disabled])")];
      expect(buttons.length).toBeGreaterThan(2);
      return { doc, menu, pill, buttons };
    }

    it("moves focus down with ArrowDown", async () => {
      const { doc, menu, buttons } = await openMenu();
      buttons[0].focus();

      pressKey(menu, doc, "ArrowDown");
      expect(doc.activeElement).toBe(buttons[1]);

      pressKey(menu, doc, "ArrowDown");
      expect(doc.activeElement).toBe(buttons[2]);
    });

    it("wraps from the last item to the first with one ArrowDown", async () => {
      const { doc, menu, buttons } = await openMenu();
      buttons[buttons.length - 1].focus();

      pressKey(menu, doc, "ArrowDown");
      expect(doc.activeElement).toBe(buttons[0]);
    });

    it("shows a visible focus outline on a focused menu button", async () => {
      const { doc, buttons } = await openMenu();
      buttons[0].focus();

      expect(doc.activeElement).toBe(buttons[0]);
      expect(buttons[0].matches(":focus-visible")).toBe(true);

      const style = doc.defaultView.getComputedStyle(buttons[0]);
      expect(style.outlineStyle).not.toBe("none");
      expect(style.outlineWidth).not.toBe("0px");
    });

    it("moves focus up with ArrowUp and wraps around", async () => {
      const { doc, menu, buttons } = await openMenu();
      buttons[0].focus();

      pressKey(menu, doc, "ArrowUp");
      expect(doc.activeElement).toBe(buttons[buttons.length - 1]);

      pressKey(menu, doc, "ArrowUp");
      expect(doc.activeElement).toBe(buttons[buttons.length - 2]);
    });

    it("moves focus to the last item with ArrowUp when no item has focus", async () => {
      const { doc, menu, buttons } = await openMenu();
      doc.activeElement.blur();
      expect(buttons).not.toContain(doc.activeElement);

      pressKey(menu, doc, "ArrowUp");
      expect(doc.activeElement).toBe(buttons[buttons.length - 1]);
    });

    it("moves focus to first item with Home", async () => {
      const { doc, menu, buttons } = await openMenu();
      buttons[2].focus();

      pressKey(menu, doc, "Home");
      expect(doc.activeElement).toBe(buttons[0]);
    });

    it("moves focus to last item with End", async () => {
      const { doc, menu, buttons } = await openMenu();
      buttons[0].focus();

      pressKey(menu, doc, "End");
      expect(doc.activeElement).toBe(buttons[buttons.length - 1]);
    });

    it("closes the menu and focuses the pill on Escape", async () => {
      const { doc, menu, pill } = await openMenu();
      expect(menu.hidden).toBe(false);
      expect(pill.getAttribute("aria-expanded")).toBe("true");

      pressKey(menu, doc, "Escape");
      await new Promise(resolve => setTimeout(resolve));

      expect(menu.hidden).toBe(true);
      expect(pill.getAttribute("aria-expanded")).toBe("false");
      expect(doc.activeElement).toBe(pill);
    });
  });

  describe("modal aria-expanded", () => {
    it("marks a menu command expanded while its dialog is open and collapsed after it closes", async () => {
      const doc = await makeRSDoc(makeStandardOps());
      const ui = doc.defaultView.respecUI;
      const command = doc.createElement("button");
      command.id = "test-command";
      doc.body.append(command);

      ui.freshModal("Test", doc.createTextNode("content"), command);
      expect(command.getAttribute("aria-expanded")).toBe("true");

      ui.closeModal();
      expect(command.getAttribute("aria-expanded")).toBe("false");

      ui.freshModal("Test", doc.createTextNode("content"), command);
      expect(command.getAttribute("aria-expanded")).toBe("true");
    });

    async function openErrorModal() {
      const doc = await makeRSDoc(makeStandardOps());
      doc.defaultView.respecUI.error("<p>test error</p>");
      const errorButton = doc.getElementById("respec-pill-error");
      expect(errorButton).toBeTruthy();
      errorButton.click();
      await new Promise(resolve => setTimeout(resolve));
      expect(errorButton.getAttribute("aria-expanded")).toBe("true");
      expect(doc.querySelector(".respec-modal")).toBeTruthy();
      return { doc, errorButton };
    }

    it("resets aria-expanded on error pill when modal is closed via close button", async () => {
      const { doc, errorButton } = await openErrorModal();
      const closeBtn = doc.querySelector(".close-button");
      expect(closeBtn).toBeTruthy();
      closeBtn.click();
      await new Promise(resolve => setTimeout(resolve));
      expect(doc.querySelector(".respec-modal")).toBeNull();
      expect(errorButton.getAttribute("aria-expanded")).toBe("false");
    });

    it("resets aria-expanded on error pill when modal is closed via Escape", async () => {
      const { doc, errorButton } = await openErrorModal();
      pressKey(doc, doc, "Escape");
      await new Promise(resolve => setTimeout(resolve));
      expect(doc.querySelector(".respec-modal")).toBeNull();
      expect(errorButton.getAttribute("aria-expanded")).toBe("false");
    });
  });

  describe("right-to-left documents", () => {
    async function makeUiDoc(htmlAttrs, { classicScrollbar = false } = {}) {
      const ops = { ...makeStandardOps(), htmlAttrs };
      const doc = await makeRSDoc(ops, null, "display: block");
      if (classicScrollbar) {
        // Linux and Windows draw a scrollbar that takes room; macOS overlays it.
        // Chrome and Safari honor the pseudo-element; Firefox ignores it.
        const style = doc.createElement("style");
        style.textContent =
          "html { overflow-y: scroll } html::-webkit-scrollbar { width: 15px }";
        doc.head.append(style);
      }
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
      // The page box starts after a left-hand scrollbar, which the viewport edge does not.
      const root = doc.documentElement.getBoundingClientRect();
      return {
        width,
        pillEndGap:
          dir === "rtl" ? pill.left - root.left : root.right - pill.right,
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

    for (const [dir, classicScrollbar] of [
      ["ltr", false],
      ["rtl", false],
      ["ltr", true],
      ["rtl", true],
    ]) {
      const beside = classicScrollbar ? " beside a classic scrollbar" : "";
      it(`places the pill, modal and spacing by inline direction when dir is ${dir}${beside}`, async () => {
        const m = measure(await makeUiDoc({ dir }, { classicScrollbar }), dir);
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
