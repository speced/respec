// Needs www.w3.org: base.css, dark.css and fixup.js load from there, as in the rest of this suite.
const http = require("http");
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer");

const LIGHT_TYPE = "rgb(0, 90, 156)";
const DARK_TYPE = "rgb(108, 180, 238)";
const LAUNCH_TIMEOUT = 120000;
const TOKENS = [
  ".idlID",
  ".idlType",
  ".idlName",
  ".extAttr",
  ".idlSectionComment",
  ".idlSuperclass",
];

const IDL = `// a section comment
[Exposed=Window]
interface Foo : Bar {
  attribute DOMString baz;
};
enum E { "a" };`;

describe("WebIDL - colors under color schemes", () => {
  let server;
  let browser;
  let port;

  beforeAll(async () => {
    jasmine.DEFAULT_TIMEOUT_INTERVAL = LAUNCH_TIMEOUT + 60000;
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
      fs.readFile(path.join(__dirname, "../", url.pathname), (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
        res.writeHead(200, {
          "Content-Type": url.pathname.endsWith(".js")
            ? "text/javascript"
            : "text/plain",
        });
        res.end(data);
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

  // Loads the fixture and returns the page once ReSpec and fixup.js have both run.
  async function load({ os, params = {} }) {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([
      { name: "prefers-color-scheme", value: os },
    ]);
    const query = new URLSearchParams(params).toString();
    await page.goto(`http://localhost:${port}/?${query}`);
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

  // Returns color and contrast against the nearest opaque background, per selector.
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
        const target =
          sel === ".idlHeader"
            ? document.querySelector(".idlHeader")
            : document.querySelector(`pre.idl ${sel}`);
        if (!target) {
          out[sel] = null;
          continue;
        }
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

  it("keeps light colors when the OS is dark but the spec did not opt in", async () => {
    const page = await load({ os: "dark" });
    const m = await measure(page, [".idlType"]);
    expect(m[".idlType"].color).toBe(LIGHT_TYPE);
  });

  it("uses dark colors when the spec opted in and the OS is dark", async () => {
    const page = await load({ os: "dark", params: OPT_IN });
    const m = await measure(page, TOKENS);
    expect(m[".idlType"].color).toBe(DARK_TYPE);
    for (const sel of TOKENS) {
      expect(`${sel} ${m[sel].contrast >= 4.5}`).toBe(`${sel} true`);
    }
  });

  it("uses dark colors when the reader toggles Dark on a light OS", async () => {
    const page = await load({ os: "light", params: OPT_IN });
    await toggle(page, "dark");
    const m = await measure(page, [".idlType"]);
    expect(m[".idlType"].color).toBe(DARK_TYPE);
  });

  it("uses light colors when the reader toggles Light on a dark OS", async () => {
    const page = await load({ os: "dark", params: OPT_IN });
    await toggle(page, "light");
    const m = await measure(page, [".idlType"]);
    expect(m[".idlType"].color).toBe(LIGHT_TYPE);
  });

  it("keeps light colors when darkMode is false and the OS is dark", async () => {
    const page = await load({ os: "dark", params: { darkMode: "false" } });
    const m = await measure(page, [".idlType"]);
    expect(m[".idlType"].color).toBe(LIGHT_TYPE);
  });

  it("lets the spec's --def-border and --defrow-border style the header", async () => {
    const page = await load({
      os: "dark",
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

  // The reporter's own item in speced/respec#4871: the light-mode "WebIDL" label.
  it("gives the light-mode WebIDL header at least 4.5:1 contrast", async () => {
    const page = await load({ os: "light" });
    const m = await measure(page, [".idlHeader"]);
    expect(m[".idlHeader"].contrast).toBeGreaterThanOrEqual(4.5);
  });
});
