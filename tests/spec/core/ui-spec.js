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

  /** @param {string} color computed color, such as "rgba(1, 2, 3, 0.5)" */
  const rgb = color => color.match(/[\d.]+/g).map(Number);

  /** @param {number[]} color red, green and blue */
  function luminance(color) {
    const [r, g, b] = color.map(value => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  /**
   * @param {number[]} a
   * @param {number[]} b
   */
  function contrast(a, b) {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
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

  it("shows the plugin name with enough contrast", async () => {
    const doc = await makeRSDoc(makeStandardOps(), null, "display: block");
    const ui = doc.defaultView.respecUI;
    const details = {
      name: "ReSpecError",
      message: "test",
      plugin: "core/test",
    };
    ui.error(details);
    ui.warning(details);

    for (const type of ["error", "warning"]) {
      doc.getElementById(`respec-pill-${type}`).click();
      const text = doc.querySelector(`.respec-${type}-list .respec-plugin`);
      const list = text.closest("ol");
      const [r, g, b, alpha = 1] = rgb(window.getComputedStyle(text).color);
      const background = rgb(window.getComputedStyle(list).backgroundColor);
      const color = [r, g, b].map(
        (value, i) => value * alpha + background[i] * (1 - alpha)
      );
      // WCAG 2.2, success criterion 1.4.3
      expect(contrast(color, background))
        .withContext(type)
        .toBeGreaterThanOrEqual(4.5);
    }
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
});
