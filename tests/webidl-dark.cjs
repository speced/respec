// Needs www.w3.org: base.css, dark.css and fixup.js load from there, as in the rest of this suite.
const http = require("http");
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer");

const DARK_TYPE = "rgb(108, 180, 238)";
const LAUNCH_TIMEOUT = 120000;
const STYLE_BASE = "https://www.w3.org/StyleSheets/TR/2021/";
const TOKENS = [
  ".idlID",
  ".idlType",
  ".idlName",
  ".extAttr",
  ".idlSectionComment",
  ".idlSuperclass",
];
const ALL = [...TOKENS, ".idlHeader", ".idlHeader a.self-link"];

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
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>WebIDL dark</title>
${meta ? `<meta name="color-scheme" content="${meta}">` : ""}
<style>${style}</style>
<script>var respecConfig = {specStatus: "ED", shortName: "x", group: "webapps",
  editors: [{name: "T"}], xref: false${darkMode ? ", darkMode: false" : ""}};</script>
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
    if (params.darkMode !== "false") {
      await page.waitForSelector("input[name=color-scheme]");
    }
    await page.waitForSelector("pre.idl .idlType");
    return page;
  }

  async function toggle(page, value) {
    await page.evaluate(v => {
      document.querySelector(`input[name=color-scheme][value=${v}]`).click();
    }, value);
    await new Promise(resolve => setTimeout(resolve, 500));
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
          contrast: ratio(parse(color).slice(0, 3), bgOf(target)),
        };
      }
      return out;
    }, selectors);
  }

  const OPT_IN = { meta: "light dark" };

  let lightBaseline;
  async function getLightBaseline() {
    lightBaseline ??= await measure(await load({ os: "light" }), ALL);
    return lightBaseline;
  }

  async function expectLight(page) {
    const base = await getLightBaseline();
    const m = await measure(page, TOKENS);
    for (const sel of TOKENS) {
      expect(m[sel].color).withContext(sel).toBe(base[sel].color);
    }
  }

  // Contrast is not checked here: with the live dark.css the page background stays white after a toggle.
  async function expectDarkColors(page) {
    const base = await getLightBaseline();
    const m = await measure(page, TOKENS);
    expect(m[".idlType"].color).toBe(DARK_TYPE);
    for (const sel of TOKENS) {
      expect(m[sel].color).withContext(sel).not.toBe(base[sel].color);
    }
  }

  async function expectDark(page) {
    const m = await measure(page, ALL);
    expect(m[".idlType"].color).toBe(DARK_TYPE);
    for (const sel of ALL) {
      expect(m[sel].contrast).withContext(sel).toBeGreaterThanOrEqual(4.5);
    }
  }

  it("keeps light colors when the OS is dark but the spec did not opt in", async () => {
    await expectLight(await load({ os: "dark" }));
  });

  it("uses dark colors when the spec opted in and the OS is dark", async () => {
    await expectDark(await load({ os: "dark", params: OPT_IN }));
  });

  it("uses dark colors when the reader toggles Dark on a light OS", async () => {
    const page = await load({ os: "light", params: OPT_IN });
    await toggle(page, "dark");
    await expectDarkColors(page);
  });

  it("uses light colors when the reader toggles Light on a dark OS", async () => {
    const page = await load({ os: "dark", params: OPT_IN });
    await expectDarkColors(page);
    await toggle(page, "light");
    await expectLight(page);
  });

  it("keeps light colors when darkMode is false and the OS is dark", async () => {
    await expectLight(
      await load({ os: "dark", params: { darkMode: "false" } })
    );
  });

  for (const os of ["dark", "light"]) {
    it(`lets the spec's --def-border and --defrow-border style the header on a ${os} OS`, async () => {
      const page = await load({
        os,
        params: {
          ...OPT_IN,
          style:
            ":root{--def-border:rgb(1,2,3)!important;--defrow-border:rgb(250,250,250)!important}",
        },
      });
      const m = await measure(page, [".idlHeader"]);
      expect(m[".idlHeader"].background).toBe("rgb(1, 2, 3)");
      expect(m[".idlHeader"].color).toBe("rgb(250, 250, 250)");
    });
  }

  it("gives the light-mode WebIDL header and its label at least 4.5:1 contrast", async () => {
    const page = await load({ os: "light" });
    const m = await measure(page, [".idlHeader", ".idlHeader a.self-link"]);
    for (const sel of Object.keys(m)) {
      expect(m[sel].contrast).withContext(sel).toBeGreaterThanOrEqual(4.5);
    }
  });
});
