"use strict";
// Every highlight.js token color in ReSpec's theme must reach 4.5:1 on the code block background
// in light and dark modes. Tokens come from the theme's own CSS rules, so new classes are covered.
const http = require("http");
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer");

const LAUNCH_TIMEOUT = 120000;
const TEXT_FALLBACK = "rgb(255, 255, 255)";

describe("Highlight - token colors under color schemes", () => {
  let server;
  let browser;
  let port;
  jasmine.DEFAULT_TIMEOUT_INTERVAL = LAUNCH_TIMEOUT + 60000;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/") {
        const meta = url.searchParams.get("meta") || "";
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Highlight dark</title>
${meta ? `<meta name="color-scheme" content="${meta}">` : ""}
<script>var respecConfig = {specStatus: "ED", shortName: "x", group: "webapps",
  editors: [{name: "T"}], xref: false};</script>
<script src="/builds/respec-w3c.js"></script></head>
<body><section id="abstract"><p>A</p></section><section id="sotd"><p>S</p></section>
<section id="code"><h2>Code</h2><pre class="example">console.log(1);</pre>
<pre class="nohighlight"><code class="hljs" id="sample"></code></pre></section></body></html>`);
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

  async function load({ os, meta = "" }) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.emulateMediaFeatures([
      { name: "prefers-color-scheme", value: os },
    ]);
    await page.goto(
      `http://localhost:${port}/?meta=${encodeURIComponent(meta)}`
    );
    await page.evaluate(() => document.respec.ready);
    // Build one span per token class found in ReSpec's own highlight theme.
    await page.evaluate(() => {
      const classes = new Set();
      for (const sheet of document.styleSheets) {
        if (sheet.ownerNode?.tagName !== "STYLE") continue;
        for (const rule of sheet.cssRules) {
          if (!rule.selectorText || !rule.style?.color) continue;
          for (const part of rule.selectorText.split(",")) {
            const names = part.match(/\.hljs-[\w-]+/g);
            if (names) classes.add(names[names.length - 1].slice(1));
          }
        }
      }
      const code = document.getElementById("sample");
      code.innerHTML = [...classes]
        .sort()
        .map(c => `<span class="${c}">${c}</span>\n`)
        .join("");
    });
    return { context, page };
  }

  async function toggle(page, value) {
    await page.evaluate(v => {
      document.querySelector(`input[name=color-scheme][value=${v}]`).click();
    }, value);
    await page.waitForFunction(
      v => {
        const bg = getComputedStyle(
          document.getElementById("sample")
        ).backgroundColor;
        return (bg === "rgb(40, 44, 52)") === (v === "dark");
      },
      { polling: 100 },
      value
    );
  }

  function tokenContrasts(page, { paper = false } = {}) {
    return page.evaluate(
      (fallback, onPaper) => {
        const parse = c => c.match(/[\d.]+/g).map(Number);
        const lum = ([r, g, b]) =>
          [r, g, b]
            .map(v => {
              v /= 255;
              return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            })
            .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const code = document.getElementById("sample");
        // Chrome drops background colors when printing, so printed code sits on white paper.
        const bg = onPaper
          ? [255, 255, 255]
          : parse(getComputedStyle(code).backgroundColor).slice(0, 3);
        const out = {};
        for (const span of code.querySelectorAll("span")) {
          const color = parse(getComputedStyle(span).color).slice(0, 3);
          const [hi, lo] = [lum(color), lum(bg)].sort((x, y) => y - x);
          out[span.className] = {
            color: getComputedStyle(span).color,
            ratio: (hi + 0.05) / (lo + 0.05),
          };
        }
        out.__background = getComputedStyle(code).backgroundColor || fallback;
        return out;
      },
      TEXT_FALLBACK,
      paper
    );
  }

  async function expectReadable(page, options) {
    const contrasts = await tokenContrasts(page, options);
    expect(Object.keys(contrasts).length).toBeGreaterThan(5);
    for (const [name, { ratio }] of Object.entries(contrasts)) {
      if (name === "__background") continue;
      expect(ratio).withContext(name).toBeGreaterThanOrEqual(4.5);
    }
  }

  it("gives every token at least 4.5:1 contrast on the light code block", async () => {
    const { context, page } = await load({ os: "light" });
    await expectReadable(page);
    await context.close();
  });

  it("gives every token at least 4.5:1 contrast on the dark code block when the OS is dark and the spec opted in", async () => {
    const { context, page } = await load({ os: "dark", meta: "light dark" });
    await expectReadable(page);
    await context.close();
  });

  it("gives every token at least 4.5:1 contrast on the dark code block when the reader toggles Dark", async () => {
    const { context, page } = await load({ os: "light", meta: "light dark" });
    await toggle(page, "dark");
    await expectReadable(page);
    await context.close();
  });

  it("gives every token at least 4.5:1 contrast on the light code block when the reader toggles Light on a dark OS", async () => {
    const { context, page } = await load({ os: "dark", meta: "light dark" });
    await toggle(page, "light");
    await expectReadable(page);
    await context.close();
  });

  it("gives every token at least 4.5:1 contrast on white paper when the OS is dark and the code prints", async () => {
    const { context, page } = await load({ os: "dark", meta: "light dark" });
    await page.emulateMediaType("print");
    await expectReadable(page, { paper: true });
    await context.close();
  });

  it("gives every token at least 4.5:1 contrast on white paper when the reader toggles Dark and the code prints", async () => {
    const { context, page } = await load({ os: "light", meta: "light dark" });
    await toggle(page, "dark");
    await page.emulateMediaType("print");
    await expectReadable(page, { paper: true });
    await context.close();
  });
});
