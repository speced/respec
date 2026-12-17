// Needs www.w3.org: base.css, dark.css and fixup.js load from there, as in the rest of this suite.
const http = require("http");
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer");

const LIGHT_COLORS = {
  ".idlID": "rgb(0, 90, 156)",
  ".idlType": "rgb(0, 90, 156)",
  ".idlName": "rgb(192, 56, 0)",
  ".extAttr": "rgb(102, 102, 102)",
  ".idlSectionComment": "rgb(102, 102, 102)",
  ".idlSuperclass": "rgb(0, 90, 156)",
};
const DARK_COLORS = {
  ".idlID": "rgb(108, 180, 238)",
  ".idlType": "rgb(108, 180, 238)",
  ".idlName": "rgb(255, 123, 79)",
  ".extAttr": "rgb(170, 170, 170)",
  ".idlSectionComment": "rgb(153, 153, 153)",
  ".idlSuperclass": "rgb(108, 180, 238)",
};
const LAUNCH_TIMEOUT = 120000;
const STYLE_BASE = "https://www.w3.org/StyleSheets/TR/2021/";
const TOKENS = Object.keys(LIGHT_COLORS);

const IDL = `// a section comment
[Exposed=Window]
interface Foo : Bar {
  attribute DOMString baz;
};`;

describe("WebIDL - colors under color schemes", () => {
  let server;
  let browser;
  let port;
  const w3cStyles = new Map();
  jasmine.DEFAULT_TIMEOUT_INTERVAL = LAUNCH_TIMEOUT + 60000;

  beforeAll(async () => {
    // Chrome blocks these cross-origin stylesheets with ERR_BLOCKED_BY_RESPONSE.NotSameOrigin
    // when a dark OS preloads them, so the test serves live copies itself.
    for (const name of ["base.css", "dark.css", "W3C-ED"]) {
      const response = await fetch(STYLE_BASE + name);
      w3cStyles.set(STYLE_BASE + name, await response.text());
    }
    server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/") {
        const meta = url.searchParams.get("meta") || "";
        const style = url.searchParams.get("style") || "";
        const darkMode = url.searchParams.get("darkMode") === "false";
        const noToc = url.searchParams.get("noTOC") === "true";
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>WebIDL dark</title>
${meta ? `<meta name="color-scheme" content="${meta}">` : ""}
<style>${style}</style>
<script>var respecConfig = {specStatus: "ED", shortName: "x", group: "webapps",
  editors: [{name: "T"}], xref: false${darkMode ? ", darkMode: false" : ""}${noToc ? ", noTOC: true" : ""}};</script>
<script src="/builds/respec-w3c.js"></script></head>
<body><section id="abstract"><p>A</p></section><section id="sotd"><p>S</p></section>
<section id="idl"><h2>IDL</h2><pre class="idl">${IDL}</pre></section></body></html>`);
        return;
      }
      const file = path.basename(url.pathname);
      fs.readFile(path.join(__dirname, "../builds", file), (err, data) => {
        res.writeHead(err ? 404 : 200, { "Content-Type": "text/javascript" });
        res.end(err ? "Not Found" : data);
      });
    });
    await new Promise(resolve =>
      server.listen(0, () => {
        port = server.address().port;
        resolve();
      })
    );
    browser = await puppeteer.launch({
      headless: true,
      timeout: LAUNCH_TIMEOUT,
    });
  });

  afterAll(async () => {
    if (browser) await browser.close();
    if (server) await new Promise(resolve => server.close(resolve));
  });

  async function load({ os, params = {} }) {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([
      { name: "prefers-color-scheme", value: os },
    ]);
    await page.setRequestInterception(true);
    page.on("request", request => {
      const body = w3cStyles.get(request.url());
      if (body === undefined) return request.continue();
      return request.respond({ status: 200, contentType: "text/css", body });
    });
    const query = new URLSearchParams(params).toString();
    await page.goto(`http://localhost:${port}/?${query}`);
    // Measuring before base.css applies reads fallback colors no spec ever sees.
    // Polling by timer: requestAnimationFrame never fires in a background tab.
    await page.waitForFunction(
      () =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--def-border")
          .trim() !== "",
      { polling: 100 }
    );
    if (params.darkMode !== "false" && params.noTOC !== "true") {
      await page.waitForSelector("input[name=color-scheme]");
    }
    await page.waitForSelector("pre.idl .idlType");
    return page;
  }

  // ReSpec loads dark.css after the click, so the IDL background flips a moment later than the
  // text colors. Wait for the background before measuring, or the test reads light text on a light block.
  async function toggle(page, value) {
    await page.evaluate(v => {
      document.querySelector(`input[name=color-scheme][value=${v}]`).click();
    }, value);
    await page.waitForFunction(
      v =>
        (getComputedStyle(document.querySelector("pre.idl")).backgroundColor !==
          "rgb(221, 238, 255)") ===
        (v === "dark"),
      { polling: 100 },
      value
    );
  }

  function measure(page, selectors) {
    return page.evaluate(sels => {
      const parse = c => c.match(/[\d.]+/g).map(Number);
      const lum = ([r, g, b]) =>
        [r, g, b]
          .map(v => {
            v /= 255;
            return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          })
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const ratio = (a, b) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
      };
      const bgOf = el => {
        for (let n = el; n; n = n.parentElement) {
          const c = parse(getComputedStyle(n).backgroundColor);
          if (c.length < 4 || c[3] > 0) return c.slice(0, 3);
        }
        return [255, 255, 255];
      };
      const out = {};
      for (const sel of sels) {
        const target = document.querySelector(`pre.idl ${sel}`);
        const color = getComputedStyle(target).color;
        out[sel] = {
          color,
          background: getComputedStyle(target).backgroundColor,
          effective: `rgb(${bgOf(target).join(", ")})`,
          contrast: ratio(parse(color).slice(0, 3), bgOf(target)),
        };
      }
      return out;
    }, selectors);
  }

  const OPT_IN = { meta: "light dark" };

  async function expectColors(page, expected) {
    const measured = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(measured[sel].color).withContext(sel).toBe(expected[sel]);
    }
  }

  it("uses dark colors when the OS is dark and the spec did not opt in, because the W3C dark sheet applies", async () => {
    await expectColors(await load({ os: "dark" }), DARK_COLORS);
  });

  it("gives every IDL class at least 4.5:1 contrast against its effective background when the OS is dark and the spec did not opt in", async () => {
    const page = await load({ os: "dark" });
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast)
        .withContext(`${sel} text ${m[sel].color} on ${m[sel].effective}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps light colors on a light block when the OS is light and the reader toggles nothing", async () => {
    const page = await load({ os: "light" });
    const m = await measure(page, TOKENS);
    expect(m[".idlID"].effective).toBe("rgb(221, 238, 255)");
    await expectColors(page, LIGHT_COLORS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast)
        .withContext(`${sel} text ${m[sel].color} on ${m[sel].effective}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps light colors on a light block when the spec has no table of contents and the OS is dark", async () => {
    const page = await load({ os: "dark", params: { noTOC: "true" } });
    const m = await measure(page, TOKENS);
    expect(m[".idlID"].effective).toBe("rgb(221, 238, 255)");
    await expectColors(page, LIGHT_COLORS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast)
        .withContext(`${sel} text ${m[sel].color} on ${m[sel].effective}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps light colors on a light block when darkMode is false and the OS is dark, without the meta", async () => {
    const page = await load({ os: "dark", params: { darkMode: "false" } });
    const m = await measure(page, TOKENS);
    expect(m[".idlID"].effective).toBe("rgb(221, 238, 255)");
    await expectColors(page, LIGHT_COLORS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast)
        .withContext(`${sel} text ${m[sel].color} on ${m[sel].effective}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives every IDL class at least 4.5:1 contrast against its effective background when the spec says light and the OS is dark", async () => {
    const page = await load({ os: "dark", params: { meta: "light" } });
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast)
        .withContext(`${sel} text ${m[sel].color} on ${m[sel].effective}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it("uses readable dark colors when the spec opted in and the OS is dark", async () => {
    const page = await load({ os: "dark", params: OPT_IN });
    await expectColors(page, DARK_COLORS);
    const measured = await measure(page, [...TOKENS, ".idlHeader"]);
    for (const [sel, { contrast }] of Object.entries(measured)) {
      expect(contrast).withContext(sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("uses dark colors when the reader toggles Dark on a light OS", async () => {
    const page = await load({ os: "light", params: OPT_IN });
    await toggle(page, "dark");
    await expectColors(page, DARK_COLORS);
  });

  it("uses light colors when the reader toggles Light on a dark OS", async () => {
    const page = await load({ os: "dark", params: OPT_IN });
    await expectColors(page, DARK_COLORS);
    await toggle(page, "light");
    await expectColors(page, LIGHT_COLORS);
  });

  it("keeps light colors and shows no toggle when darkMode is false on a dark OS that opted in", async () => {
    const page = await load({
      os: "dark",
      params: { ...OPT_IN, darkMode: "false" },
    });
    expect(await page.$("input[name=color-scheme]")).toBeNull();
    await expectColors(page, LIGHT_COLORS);
  });

  for (const os of ["dark", "light"]) {
    it(`lets the spec's --def-border and --idl-header-text style the header on a ${os} OS`, async () => {
      const page = await load({
        os,
        params: {
          ...OPT_IN,
          style:
            ":root{--def-border:rgb(1,2,3)!important;--idl-header-text:rgb(250,250,250)!important}",
        },
      });
      const m = await measure(page, [".idlHeader", ".idlHeader a.self-link"]);
      expect(m[".idlHeader"].background).toBe("rgb(1, 2, 3)");
      expect(m[".idlHeader"].color).toBe("rgb(250, 250, 250)");
      expect(m[".idlHeader a.self-link"].color).toBe("rgb(250, 250, 250)");
    });
  }

  it("gives the light-mode WebIDL header and its label at least 4.5:1 contrast", async () => {
    const page = await load({ os: "light" });
    const m = await measure(page, [".idlHeader", ".idlHeader a.self-link"]);
    for (const sel of Object.keys(m)) {
      expect(m[sel].contrast).withContext(sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives every light-mode IDL class at least 4.5:1 contrast on the OS-light path", async () => {
    const page = await load({ os: "light", params: OPT_IN });
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast).withContext(sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives every light-mode IDL class at least 4.5:1 contrast when the reader toggles Light on a dark OS", async () => {
    const page = await load({ os: "dark", params: OPT_IN });
    await toggle(page, "light");
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast).withContext(sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives every dark-mode IDL class at least 4.5:1 contrast when the reader toggles Dark on a light OS", async () => {
    const page = await load({ os: "light", params: OPT_IN });
    await toggle(page, "dark");
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(m[sel].contrast).withContext(sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  // Chrome leaves background colors out of printouts by default, so the paper is white.
  function contrastOnWhite(color) {
    const lum = ([r, g, b]) =>
      [r, g, b]
        .map(v => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        })
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return 1.05 / (lum(color.match(/[\d.]+/g).map(Number)) + 0.05);
  }

  it("keeps light IDL colors, readable on paper, when the OS is dark and the page prints", async () => {
    const page = await load({ os: "dark", params: OPT_IN });
    await page.emulateMediaType("print");
    await expectColors(page, LIGHT_COLORS);
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(contrastOnWhite(m[sel].color))
        .withContext(sel)
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps light IDL colors, readable on paper, when the reader toggles Dark and the page prints", async () => {
    const page = await load({ os: "light", params: OPT_IN });
    await toggle(page, "dark");
    await page.emulateMediaType("print");
    await expectColors(page, LIGHT_COLORS);
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(contrastOnWhite(m[sel].color))
        .withContext(sel)
        .toBeGreaterThanOrEqual(4.5);
    }
  });
});
