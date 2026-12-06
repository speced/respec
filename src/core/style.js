// @ts-check
// Module core/style
// The purpose of this module is to insert the default ReSpec CSS into the document.
// If you don't want to use the default ReSpec CSS, set the `noReSpecCSS` configuration
// option to `true`. If you want to use your own styles, create a ReSpec profile that
// includes your own styles and sets the `noReSpecCSS` configuration option to `true`.

/**
 * Module Name.
 * @type {string}
 */
export const name = "core/style";

import css from "../styles/respec.css.js";
import { insertStyle } from "./insert-style.js";

// Opportunistically inserts the style to reduce some FOUC.
// Goes ahead of author stylesheets so their rules win ties.
const styleElement = insertStyle(css, {
  id: "respec-mainstyle",
  before: document.head.querySelector(
    ":scope > link[rel~='stylesheet'], :scope > style"
  ),
});

/**
 * Removes the ReSpec CSS if the `noReSpecCSS` configuration option is `true`.
 * @param {Conf} conf The document configuration object.
 */
export function run(conf) {
  if (conf.noReSpecCSS) {
    styleElement.remove();
  }
}
