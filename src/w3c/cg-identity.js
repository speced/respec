// @ts-check
/**
 * Module w3c/cg-identity
 *
 * Declares what a Community Group specification is, for cg-spec-assets'
 * cg-metadata.js: which kind of document it is, which entry of the collected
 * status metadata belongs to it, and how mature it is.
 *
 * This runs after core/github and w3c/level, both of which can still change
 * `shortName`, and that name is the metadata lookup key.
 */

import { docLink, showError } from "../core/utils.js";
import { html } from "../core/import-maps.js";
import { isCGSpec } from "./cg-assets.js";
import { sub } from "../core/pubsubhub.js";

export const name = "w3c/cg-identity";

/** @param {Conf} conf */
export function run(conf) {
  if (!isCGSpec(conf)) return;

  if (!conf.shortName) {
    const specStatus = conf.specStatus ?? "";
    const msg = docLink`The ${"[shortName]"} configuration option is required for a \`"${specStatus}"\` document.`;
    const hint = docLink`The status metadata of a Community Group specification is looked up by short name. Please set ${"[shortName]"} to the specification's short name.`;
    showError(msg, name, { hint });
    // Without it there is nothing to look the metadata up by, so say nothing
    // rather than publish an identity that cannot resolve.
    return;
  }

  const type = conf.specStatus === "CG-SNAPSHOT" ? "snapshot" : "living";
  document.head.append(
    html`<meta name="cg-spec-type" content="${type}" />`,
    html`<meta name="cg-spec-shortname" content="${conf.shortName}" />`,
    html`<meta name="cg-spec-maturity" content="${conf.cgMaturity}" />`
  );

  // State of the metadata for this document. cg-metadata.js overwrites it
  // with "fresh", "stale" or "unknown-type".
  document.documentElement.dataset.cgMetadata = "static";
  sub(
    "beforesave",
    /** @param {HTMLElement} exportRoot */ exportRoot => {
      exportRoot.dataset.cgMetadata = "static";
      // reset regions populated by cg-metadata.js
      for (const region of exportRoot.querySelectorAll("[data-cg-region]")) {
        for (const node of [...region.childNodes]) {
          if (node.nodeName !== "NOSCRIPT") node.remove();
        }
      }
    }
  );
}
