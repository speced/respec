// @ts-check
/**
 * Module w3c/cg-assets
 *
 * The style sheets and scripts of the Community Group specification redesign,
 * which live in w3c/cg-spec-assets rather than in /StyleSheets/TR/2021/. Only
 * the `cgRedesignStatus` documents use them; `CG-DRAFT` and `CG-FINAL` keep
 * the older W3C-hosted CG styles.
 *
 * The markup this emits is the contract documented in cg-spec-assets' README,
 * under "How a specification uses these".
 */

import { cgRedesignStatus } from "./headers.js";
import { createResourceHint } from "../core/utils.js";
import { disableDarkStyles } from "../core/insert-style.js";
import { html } from "../core/import-maps.js";
import { sub } from "../core/pubsubhub.js";

export const name = "w3c/cg-assets";

export const CG_ASSETS_BASE = "https://incubation.w3.org/assets/specs-2026/";

/** @param {string} path */
export function cgAssetUrl(path) {
  return new URL(path, CG_ASSETS_BASE).href;
}

/** @param {Conf} conf */
export function isCGSpec(conf) {
  return cgRedesignStatus.includes(conf.specStatus ?? "");
}

/**
 * base.css, cg-spec.css and dark.css all set the same `:root` custom properties
 * at equal specificity, so a document that loads them out of order gets the
 * wrong colours. Keep them adjacent and in this order, live and on save.
 */
const STYLES = ["css/base.css", "css/cg-spec.css", "css/dark.css"];

/** Dark mode assets */
const DARK_STYLE = "css/dark.css";
const DARK_SCRIPT = "js/dark.js";

/** @type {{ path: string; defer?: boolean }[]} */
const SCRIPTS = [
  { path: "js/cg-fixup.js" },
  { path: "js/dark.js" },
  { path: "js/cg-metadata.js", defer: true },
];

/**
 * Drops the w3.org styles and hints that this module's sibling w3c/style adds
 * at import time, before any configuration is readable.
 */
function removeTRAssets() {
  const selectors = [
    'head link[rel~="preconnect"][href^="https://www.w3.org"]',
    'head link[rel~="preload"][href^="https://www.w3.org/StyleSheets/TR/"]',
    'head link[rel~="preload"][href^="https://www.w3.org/scripts/TR/"]',
    'head link[rel~="stylesheet"][href^="https://www.w3.org/StyleSheets/TR/"]',
  ];
  for (const link of document.querySelectorAll(selectors.join(", "))) {
    link.remove();
  }
}

/** @param {string[]} styles */
function createResourceHints(styles) {
  /** @type {ResourceHintOption[]} */
  const opts = [{ hint: "preconnect", href: CG_ASSETS_BASE }];
  for (const path of styles) {
    opts.push({ hint: "preload", href: cgAssetUrl(path), as: "style" });
  }
  return opts.map(createResourceHint);
}

/**
 * The dark sheet carries `media` so that a reader without JavaScript still gets
 * a palette matching their system, and `class="dark-mode"` so that
 * cg-spec-assets' dark.js can find the sheet it drives from the theme picker.
 *
 * @param {string} path
 */
function createStyleLink(path) {
  const href = cgAssetUrl(path);
  return path.endsWith("dark.css")
    ? html`<link
        rel="stylesheet"
        class="dark-mode"
        media="(prefers-color-scheme: dark)"
        href="${href}"
      />`
    : html`<link rel="stylesheet" href="${href}" />`;
}

/**
 * @param {string} path
 * @param {object} [options]
 * @param {boolean} [options.defer]
 */
function createScript(path, { defer = false } = {}) {
  const script = html`<script src="${cgAssetUrl(path)}"></script>`;
  if (defer) script.defer = true;
  script.async = false;
  return html`<script
    src="${cgAssetUrl(path)}"
    defer=${defer}
    async=${false}
  ></script>`;
}

/**
 * Puts the exported document back the way the generator wrote it.
 *
 * The three scripts run in ReSpec's own browser, so whatever they did to suit
 * that one reader -- which theme was showing, whether the status metadata
 * loaded -- would otherwise be published as everyone's starting state. This is
 * the same job w3c/style's `styleMover` and `restoreDarkLinkState` do for the
 * W3C TR assets.
 *
 * Note this receives the cloned `<html>` element, not a document; see
 * core/exporter.
 *
 * @param {Element} exportRoot
 */
function restoreExportedState(exportRoot) {
  const head = exportRoot.querySelector("head");
  // Order matters as much on disk as it does live: all three sheets set the
  // same `:root` custom properties at equal specificity.
  for (const path of STYLES) {
    const link = exportRoot.querySelector(
      `head link[rel~="stylesheet"][href="${cgAssetUrl(path)}"]`
    );
    if (!link) continue;
    head?.append(link);
    // dark.js swaps the media list for "all" / "not all" to follow the reader's
    // theme. Published like that, a reader without scripting gets either an
    // unconditional dark page or no dark palette at all.
    if (path.endsWith("dark.css")) {
      link.setAttribute("media", "(prefers-color-scheme: dark)");
    }
  }

  // dark.js also marks the body while dark is showing. core/exporter already
  // drops cg-fixup.js's `toc-sidebar` / `toc-inline` for the same reason.
  exportRoot.querySelector("body")?.classList.remove("darkmode");
}

/**
 * Inserts the CG style sheets and scripts, replacing the W3C TR ones.
 *
 * `darkMode: false` drops the dark.css and dark.js.
 *
 * @param {Conf} conf
 */
export function insertCGAssets(conf) {
  const darkMode = conf.darkMode !== false;
  const styles = darkMode ? STYLES : STYLES.filter(p => p !== DARK_STYLE);
  const scripts = darkMode
    ? SCRIPTS
    : SCRIPTS.filter(({ path }) => path !== DARK_SCRIPT);

  removeTRAssets();
  if (!darkMode) disableDarkStyles();
  document.head.prepend(...createResourceHints(styles));
  for (const path of styles) {
    document.head.appendChild(createStyleLink(path));
  }
  sub("beforesave", restoreExportedState);

  // At the end, like w3c/style does for fixup.js: these scripts read the
  // finished document.
  sub(
    "end-all",
    () => {
      for (const { path, defer } of scripts) {
        document.body.appendChild(createScript(path, { defer }));
      }
    },
    { once: true }
  );
}
