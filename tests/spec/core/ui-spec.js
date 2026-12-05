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
    async function makeUiDoc(htmlAttrs) {
      const ops = { ...makeStandardOps(), htmlAttrs };
      const doc = await makeRSDoc(ops, null, "display: block");
      const ui = doc.defaultView.respecUI;
      ui.show();
      ui.error({ message: "test" });
      doc.getElementById("respec-pill-error").click();
      return doc;
    }

    function measure(doc) {
      const style = selector =>
        doc.defaultView.getComputedStyle(doc.querySelector(selector));
      const px = (selector, property) => parseFloat(style(selector)[property]);
      const pill = doc.getElementById("respec-pill").getBoundingClientRect();
      const width = doc.documentElement.clientWidth;
      return {
        width,
        pillLeftEdge: pill.left,
        pillRightGap: width - pill.right,
        uiLeft: px("#respec-ui", "left"),
        uiRight: px("#respec-ui", "right"),
        modalLeft: px(".respec-modal", "left"),
        modalRight: px(".respec-modal", "right"),
        closeMarginLeft: px(".close-button", "marginLeft"),
        closeMarginRight: px(".close-button", "marginRight"),
        infoMarginLeft: px(".respec-info-button", "marginLeft"),
        infoMarginRight: px(".respec-info-button", "marginRight"),
        itemPaddingLeft: px(".respec-error-list > li", "paddingLeft"),
        itemPaddingRight: px(".respec-error-list > li", "paddingRight"),
        iconPaddingLeft: px(".respec-cmd-icon", "paddingLeft"),
        iconPaddingRight: px(".respec-cmd-icon", "paddingRight"),
      };
    }

    it("mirrors the pill and modal when html has lang=ar dir=rtl", async () => {
      const m = measure(await makeUiDoc({ lang: "ar", dir: "rtl" }));
      expect(m.uiLeft).toBe(20);
      expect(m.pillLeftEdge).toBe(20);
      expect(m.modalRight).toBeCloseTo(m.width * 0.2, 0);
      expect(m.closeMarginRight).toBe(5);
      expect(m.closeMarginLeft).toBe(0);
      expect(m.infoMarginLeft).toBeGreaterThan(0);
      expect(m.infoMarginRight).toBe(0);
      expect(m.itemPaddingRight).toBeGreaterThan(m.itemPaddingLeft);
      expect(m.iconPaddingLeft).toBeGreaterThan(0);
      expect(m.iconPaddingRight).toBe(0);
    });

    it("keeps the pill and modal unmirrored when dir is ltr", async () => {
      const m = measure(await makeUiDoc({ lang: "en", dir: "ltr" }));
      expect(m.uiRight).toBe(20);
      expect(m.pillRightGap).toBe(20);
      expect(m.modalLeft).toBeCloseTo(m.width * 0.2, 0);
      expect(m.closeMarginLeft).toBe(5);
      expect(m.closeMarginRight).toBe(0);
      expect(m.infoMarginRight).toBeGreaterThan(0);
      expect(m.infoMarginLeft).toBe(0);
      expect(m.itemPaddingLeft).toBeGreaterThan(m.itemPaddingRight);
      expect(m.iconPaddingRight).toBeGreaterThan(0);
      expect(m.iconPaddingLeft).toBe(0);
    });
  });
});
