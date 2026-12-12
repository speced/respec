// @ts-check
// Module core/location-hash
// As ReSpec injects a bunch of stuff async, the scroll position is not always
// at the right place when we are done processing. The purpose of this module
// is to reset window's location hash, which will cause the browser to scroll
// the window to the correct point in the document when processing is done.

import { toId } from "./utils.js";

export const name = "core/location-hash";

export function run() {
  if (!window.location.hash) {
    return;
  }

  // We have to use .then() here because otherwise we would get stuck
  // awaiting this plugin to finish.
  document.respec.ready.then(() => {
    const hash = decodeURIComponent(window.location.hash).slice(1);

    let newHash = hash;
    /** @type {HTMLElement|null} */
    const element = document.getElementById(newHash);

    // Check if hash contains any non-word character.
    const isLegacyFrag = /\W/.test(newHash);

    // Allow some degree of recovery for legacy fragments format.
    // See https://github.com/speced/respec/issues/1353
    if (!element && isLegacyFrag) {
      const id = newHash
        // Replace all non-word characters with a dash.
        .replace(/[\W]+/gim, "-")
        // Remove any leading dashes.
        .replace(/^-+/, "")
        // Remove any trailing dashes.
        .replace(/-+$/, "");

      /** @type {HTMLElement|null} */
      const updatedElement = document.getElementById(id);
      if (updatedElement) {
        newHash = id;
      } else if (id.startsWith("dfn-")) {
        // Old ids were "dfn-<term>", then "dfn-<term>-0", "-1" for later dfns
        // with the same text. Now they are "dfn-<for>-<term>".
        const dfns = /** @type {HTMLElement[]} */ ([
          ...document.querySelectorAll("[data-dfn-type][id^='dfn-']"),
        ]);
        // Match whole ids: a suffix match would also take a dfn whose text only
        // ends with the term, such as "ready state" for "state".
        /** @param {string} term */
        const findByTerm = term =>
          dfns.filter(dfn => {
            const [firstFor = ""] = (dfn.dataset.dfnFor ?? "").split(",");
            return [
              `dfn-${term}`,
              `dfn-${toId(`${firstFor}-${term}`)}`,
            ].includes(dfn.id);
          });
        const [, baseTerm, suffix] = id.match(/^dfn-(.+)-(\d+)$/) ?? [];
        const target =
          findByTerm(id.slice("dfn-".length))[0] ??
          (baseTerm && findByTerm(baseTerm)[Number(suffix) + 1]);
        if (target) {
          newHash = target.id;
        }
      }
    }
    window.location.hash = `#${newHash}`;
  });
}
