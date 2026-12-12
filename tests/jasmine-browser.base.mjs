// @ts-check
// Shared jasmine-browser-runner settings for the unit and integration suites.
// Run a suite with: npx jasmine-browser-runner runSpecs --config=tests/<suite>/jasmine-browser.mjs
import { LiveSpecReporter } from "./live-spec-reporter.mjs";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { readFile } from "node:fs/promises";
import serveStatic from "serve-static";

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (/** @type {string} */ relative) => path.join(root, relative);

// Keep these headers on every file: a fetchAndCache spec reads the Expires
// header off a plain network response.
const noCache = {
  "Cache-Control": "no-cache",
  Pragma: "no-cache",
  Expires: "Tue, 01 Jan 1980 1:00:00 GMT",
};

/**
 * Answers every request with one file. The runner mounts a handler at an exact
 * path and rewrites the URL, so this must not depend on `req.url`.
 * @param {string} relative
 * @param {string} type
 */
const file = (relative, type) => async (_req, res) => {
  let body;
  try {
    body = await readFile(at(relative));
  } catch {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { "Content-Type": type, ...noCache });
  res.end(body);
};

/**
 * Serves a folder. The xref specs POST to a static JSON fixture, and
 * serve-static only answers GET and HEAD, so present a POST as a GET.
 * @param {string} relative
 */
const dir = relative => {
  const serve = serveStatic(at(relative), {
    setHeaders: res => {
      for (const [name, value] of Object.entries(noCache)) {
        res.setHeader(name, value);
      }
    },
  });
  return (req, res, next) => {
    const { method } = req;
    if (method === "POST") req.method = "GET";
    serve(req, res, error => {
      req.method = method;
      next(error);
    });
  };
};

// Set both or bibliography goes untested whichever one you set: core/biblio.js
// tries api.specref.org then respec.org/bibrefs, and an origin rewrite cannot
// separate that second one from xref.
const { RESPEC_SERVICES_BASE: services, SPECREF_BASE: specref } = process.env;
if (Boolean(specref) !== Boolean(services)) {
  const unset = specref ? "RESPEC_SERVICES_BASE" : "SPECREF_BASE";
  const reached = specref ? "respec.org/bibrefs" : "api.specref.org";
  process.emitWarning(
    `${unset} is not set, so bibliography can still reach ${reached} on production. ` +
      "Set both to test bibliography against a local service.",
    "ReSpecServiceOrigins"
  );
}

// Redirects xref, group, caniuse, baseline and bibliography requests to local
// servers; see .github/copilot-instructions.md. Empty means production.
const serviceOrigins = {
  ...(services && { "https://respec.org": services }),
  ...(specref && { "https://api.specref.org": specref }),
};

// CI sets BROWSERS to the ChromeHeadless and FirefoxHeadless names, so accept them.
const browserNames = {
  ChromeHeadless: "headlessChrome",
  FirefoxHeadless: "headlessFirefox",
  Chrome: "chrome",
  Firefox: "firefox",
  Safari: "safari",
};
const requested = process.env.BROWSERS || "headlessChrome";
const browser = Object.hasOwn(browserNames, requested)
  ? browserNames[requested]
  : requested;

/** @type {import("jasmine-browser-runner").Reporter[]} */
const reporters = [];
if (process.env.GITHUB_WORKFLOW) {
  const { createReporter } = require("../tools/github-action-reporter.cjs");
  reporters.push(createReporter());
}

const middleware = {
  "/respec-test-config.js": (_req, res) => {
    res.writeHead(200, { "Content-Type": "text/javascript", ...noCache });
    res.end(`export default ${JSON.stringify({ serviceOrigins })};`);
  },
  // Root path, or the worker's scope would not cover the runner page and the
  // spec iframes that inherit control from it.
  "/respec-test-sw.js": file("tests/spec/respec-test-sw.js", "text/javascript"),
  "/js/deps": dir("js/deps"),
  "/base": dir("."),
  "/src": dir("src"),
  "/node_modules": dir("node_modules"),
  "/tests": dir("tests"),
  "/spec": dir("tests/spec"),
  "/support-files": dir("tests/support-files"),
};

// The runner drops a helper path that matches no file, so a renamed helper would
// quietly turn its check off.
const helpers = ["tests/fail-on-script-load-error.js"];
for (const helper of helpers) {
  if (!existsSync(at(helper)))
    throw new Error(`Missing test helper: ${helper}`);
}

/**
 * @param {string[]} specFiles
 * @param {string} command how to run this suite, such as "pnpm test:unit", for the seed hint
 */
export function createConfig(specFiles, command) {
  return {
    // Resolve paths from the repository root, wherever the command runs from.
    projectBaseDir: root,
    specDir: ".",
    srcDir: ".",
    specFiles,
    helpers,
    env: { failSpecWithNoExpectations: true },
    // The specs are ES modules with a .js extension.
    esmFilenameExtension: ".js",
    browser,
    middleware,
    // The watcher spreads this cached config for each run; give it a fresh
    // console reporter so failures and pending specs cannot carry over.
    useConsoleReporter: false,
    get reporters() {
      return [new LiveSpecReporter(command, browser), ...reporters];
    },
  };
}
