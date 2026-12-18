"use strict";

import {
  flushIframes,
  getExportedDoc,
  makeBasicConfig,
  makeDefaultBody,
  makeRSDoc,
  makeStandardOps,
} from "../SpecHelper.js";

import { BROWSERS } from "../../../src/core/caniuse.js";

describe("Core — Can I Use", () => {
  afterAll(flushIframes);
  const apiURL = `${window.location.origin}/tests/data/caniuse/FEATURE.json`;

  it("uses meaningful defaults", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL,
      },
    });
    const defaultBrowsers = new Set(BROWSERS.keys());
    defaultBrowsers.delete("op_mob");
    defaultBrowsers.delete("opera");

    const doc = await makeRSDoc(ops);
    const { caniuse } = doc.defaultView.respecConfig;

    expect(caniuse.feature).toBe("FEATURE");
    expect(caniuse.browsers).toEqual([...defaultBrowsers]);
  });

  it("allows overriding defaults", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        browsers: ["firefox", "chrome"],
        apiURL,
      },
    });
    const doc = await makeRSDoc(ops);
    const { caniuse } = doc.defaultView.respecConfig;

    expect(caniuse.feature).toBe("FEATURE");
    expect(caniuse.browsers).toEqual(["firefox", "chrome"]);
  });

  it("does nothing if caniuse is not enabled", async () => {
    const ops = makeStandardOps();
    const doc = await makeRSDoc(ops);
    const { caniuse } = doc.defaultView.respecConfig;

    expect(caniuse).toBeFalsy();
    expect(doc.querySelector(".caniuse-title")).toBeFalsy();
    expect(doc.querySelector(".caniuse-stats")).toBeFalsy();
  });

  it("shows caniuse.com link on error", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL: `${window.location.origin}/tests/data/caniuse/DOES-NOT-EXIST`,
      },
    });
    const doc = await makeRSDoc(ops);

    const link = doc.querySelector(".caniuse-stats a");
    expect(link.textContent).toBe("caniuse.com");
    expect(link.href).toBe("https://caniuse.com/FEATURE");
  });

  it("shows caniuse browser support table", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL,
        browsers: ["chrome", "firefox", "ios_saf", "opera"],
      },
    });
    const doc = await makeRSDoc(ops);
    const stats = doc.querySelector(".caniuse-stats");
    const cells = stats.querySelectorAll(".caniuse-cell");
    expect(cells).toHaveSize(3);

    // Check a cell
    const [cell] = cells;
    expect(cell.title).toBe(
      "Almost supported (aka Partial support) since Firefox version 66."
    );
    expect(cell.getAttribute("aria-label")).toBe(
      "FEATURE is almost supported (aka Partial support) since Firefox version 66 on desktop."
    );

    // The logo images (sorted by deskop/mobile)
    const [firefox, chrome, safari] =
      stats.querySelectorAll(".caniuse-browser");
    expect(firefox.src).toContain("firefox.svg");
    expect(chrome.src).toContain("chrome.svg");
    expect(safari.src).toContain("safari-ios.svg");

    expect(firefox.width).toBe(20);
    expect(firefox.height).toBe(20);
    expect(chrome.alt).toBe("");

    // The parent cell has role=img with aria-label for accessibility
    const firstCell = cells[0];
    expect(firstCell.getAttribute("role")).toBe("img");

    // The version numbers
    const [firefoxVersion, chromeVersion, safariVersion] =
      stats.querySelectorAll(".browser-version");
    expect(chromeVersion.textContent).toBe("78");
    expect(firefoxVersion.textContent).toBe("66");
    expect(safariVersion.textContent).toBe("—");

    // aria-label for no-version cell uses "(version unknown)" to match visible "—"
    const safariCell = safariVersion.closest(".caniuse-cell");
    expect(safariCell.getAttribute("aria-label")).toBe(
      "FEATURE is unknown support since iOS Safari (version unknown) on mobile."
    );

    // More info link
    const moreInfoLink = stats.querySelector("a.caniuse-more-info");
    expect(moreInfoLink.href).toBe("https://caniuse.com/FEATURE");
    expect(moreInfoLink.textContent.trim()).toBe("More info");
    // .caniuse-cell would give the link white text on an undefined gradient.
    expect(moreInfoLink.classList.contains("caniuse-cell")).toBeFalse();
    expect(moreInfoLink.parentElement).toBe(stats);
  });

  it("removes irrelevant config for caniuse feature", async () => {
    const opsWithCaniuse = {
      config: makeBasicConfig(),
      body: makeDefaultBody(),
    };
    opsWithCaniuse.config.publishDate = "1999-12-11";
    opsWithCaniuse.config.caniuse = {
      feature: "FEATURE",
      apiURL,
    };
    const doc = await makeRSDoc(opsWithCaniuse);
    const text = doc.getElementById("initialUserConfig").textContent;
    const json = JSON.parse(text);
    expect(json.caniuse).toBe("FEATURE");
  });

  it("does not includes caniuse by default in exported documents", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL,
      },
    });
    const exportedDoc = await getExportedDoc(await makeRSDoc(ops));
    // make sure there is a style element with id caniuse-stylesheet
    expect(exportedDoc.querySelector("#caniuse-stylesheet")).toBeFalsy();
  });

  it("includes caniuse cells via explicit removeOnSave being false", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL,
        removeOnSave: false,
      },
    });
    const exportedDoc = await getExportedDoc(await makeRSDoc(ops));
    // make sure there is a style element with id caniuse-stylesheet
    const style = exportedDoc.querySelector("#caniuse-stylesheet");
    expect(style).toBeTruthy();
    // make sure that removeOnSave is not present in classlist
    expect(style.classList.contains("removeOnSave")).toBeFalsy();
  });

  it("allows removing caniuse cells from exported docs via configuration", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL,
        removeOnSave: true,
      },
    });
    const exportedDoc = await getExportedDoc(await makeRSDoc(ops));
    // make sure there is a style element with id caniuse-stylesheet
    const style = exportedDoc.querySelector("#caniuse-stylesheet");
    expect(style).toBeNull();
    expect(exportedDoc.querySelector(".caniuse-browser")).toBeFalsy();
  });

  it("sets the correct src for every BROWSER logo", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "payment-request",
        browsers: [...BROWSERS.keys()],
      },
    });
    const doc = await makeRSDoc(ops);
    const images = [
      ...doc.querySelectorAll(
        `.caniuse-stats img.caniuse-browser[src^='https://www.w3.org/assets/logos/browser-logos/']`
      ),
    ];
    expect(images).toHaveSize(BROWSERS.size);
  });

  it("visually groups results into desktop and mobile", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL,
      },
    });
    const doc = await makeRSDoc(ops);
    const stats = doc.querySelector(".caniuse-stats");
    const groups = stats.querySelectorAll(".caniuse-group");
    expect(groups).toHaveSize(2);
    const [desktop, mobile] = groups;
    const mobileBrowsers = mobile.querySelectorAll(".caniuse-browser");
    expect(mobileBrowsers).toHaveSize(2);
    const [chrome, safari] = mobileBrowsers;
    expect(chrome.src).toContain("chrome.svg");
    expect(safari.src).toContain("safari-ios.svg");
    const desktopBrowsers = desktop.querySelectorAll(".caniuse-browser");
    expect(desktopBrowsers).toHaveSize(1);
    const [firefox] = desktopBrowsers;
    expect(firefox.src).toContain("firefox.svg");
    expect(desktop.querySelector(".caniuse-type > span").textContent).toBe(
      "desktop"
    );
    expect(mobile.querySelector(".caniuse-type > span").textContent).toBe(
      "mobile"
    );
  });

  it("marks up the groups as a dl, with the More info link outside it", async () => {
    const ops = makeStandardOps({
      caniuse: {
        feature: "FEATURE",
        apiURL,
      },
    });
    const doc = await makeRSDoc(ops);
    const stats = doc.querySelector(".caniuse-stats");
    const list = stats.querySelector("dl.caniuse-groups");
    expect(list).not.toBeNull();
    expect(list.children).toHaveSize(2);
    for (const group of list.children) {
      expect(group.matches("div.caniuse-group")).toBeTrue();
      expect(group.children).toHaveSize(2);
      expect(group.firstElementChild.matches("dt.caniuse-type")).toBeTrue();
      expect(group.lastElementChild.matches("dd.caniuse-browsers")).toBeTrue();
    }
    const moreInfo = stats.querySelector("a.caniuse-more-info");
    expect(moreInfo).not.toBeNull();
    expect(list.contains(moreInfo)).toBeFalse();
  });

  describe("layout", () => {
    const visible = width => `width: ${width}px; height: 900px; border: 0`;
    const rect = elem => elem.getBoundingClientRect();

    async function makeDoc(width, feature = "FEATURE") {
      const ops = makeStandardOps({
        caniuse: {
          feature,
          apiURL: `${window.location.origin}/tests/data/caniuse/${feature}.json`,
          browsers: ["chrome", "firefox", "and_chr", "ios_saf"],
        },
      });
      return await makeRSDoc(ops, undefined, visible(width));
    }

    it("puts the More info link on its own row under 768px", async () => {
      const doc = await makeDoc(600);
      const link = doc.querySelector(".caniuse-stats .caniuse-more-info");
      expect(link).not.toBeNull();
      const groups = rect(doc.querySelector(".caniuse-groups"));
      expect(groups.height).toBeGreaterThan(0);
      expect(rect(link).top).toBeGreaterThanOrEqual(groups.bottom);
    });

    it("keeps the More info link beside the groups at 900px", async () => {
      const doc = await makeDoc(900);
      const link = doc.querySelector(".caniuse-stats .caniuse-more-info");
      expect(link).not.toBeNull();
      const groups = rect(doc.querySelector(".caniuse-groups"));
      expect(groups.height).toBeGreaterThan(0);
      expect(rect(link).top).toBeLessThan(groups.bottom);
      expect(rect(link).left).toBeGreaterThanOrEqual(groups.right);
    });

    it("aligns the group labels when pill counts differ", async () => {
      const doc = await makeDoc(900, "UNEQUAL");
      const [desktop, mobile] = [...doc.querySelectorAll(".caniuse-browsers")];
      // Guard: the groups must wrap to different row counts.
      expect(rect(desktop).height).toBeGreaterThan(rect(mobile).height * 1.5);
      const [desktopLabel, mobileLabel] = [
        ...doc.querySelectorAll(".caniuse-type"),
      ];
      expect(
        Math.abs(rect(desktopLabel).top - rect(mobileLabel).top)
      ).toBeLessThan(1);
    });

    it("paints the label background from the page's --bg", async () => {
      const doc = await makeDoc(900);
      doc.documentElement.style.setProperty("--bg", "rgb(1, 2, 3)");
      const span = doc.querySelector(".caniuse-type span");
      expect(doc.defaultView.getComputedStyle(span).backgroundColor).toBe(
        "rgb(1, 2, 3)"
      );
    });

    it("colors the label with the page's text color, not the color scheme", async () => {
      const doc = await makeDoc(900);
      doc.documentElement.style.setProperty("--bg", "rgb(10, 10, 10)");
      doc.body.style.color = "rgb(240, 240, 230)";
      const span = doc.querySelector(".caniuse-type span");
      const style = doc.defaultView.getComputedStyle(span);
      expect(style.backgroundColor).toBe("rgb(10, 10, 10)");
      expect(style.color).toBe("rgb(240, 240, 230)");
    });

    it("reserves a 20x20 box for logos that fail to load", async () => {
      const doc = await makeDoc(900);
      const images = [...doc.querySelectorAll("img.caniuse-browser")];
      expect(images.length).toBeGreaterThan(0);
      await Promise.all(
        images.map(
          img =>
            new Promise(resolve => {
              img.addEventListener("error", resolve, { once: true });
              img.src = "http://127.0.0.1:1/unreachable.png";
            })
        )
      );
      for (const img of images) {
        expect(img.getAttribute("alt")).toBe("");
        expect(rect(img).width).toBe(20);
        expect(rect(img).height).toBe(20);
      }
    });
  });
});
