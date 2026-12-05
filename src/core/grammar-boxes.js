// @ts-check
import { addHashId } from "./utils.js";
import { createCopyButton } from "./clipboard.js";
import css from "../styles/grammar.css.js";
import { insertStyle } from "./insert-style.js";

export const name = "core/grammar-boxes";

/** @type {ReadonlyMap<string, string>} */
const GRAMMARS = new Map([
  ["abnf", "ABNF"],
  ["ebnf", "EBNF"],
  ["bnf", "BNF"],
]);

/**
 * Add a header badge and copy button to a single grammar pre block.
 * Wraps the block content in a <code> element (matching WebIDL/CDDL pattern)
 * so that core/highlight can pick it up via the `pre > code` selector.
 *
 * @param {HTMLPreElement} pre
 * @param {string} label - display label, e.g. "ABNF"
 * @param {string} lang - grammar class name, e.g. "abnf"
 */
function processGrammarBlock(pre, label, lang) {
  addHashId(pre, `${lang}-block`);

  const code = document.createElement("code");
  code.className = lang;
  code.textContent = pre.textContent;
  pre.textContent = "";
  pre.append(code);
  pre.classList.add("def", "highlight");

  const header = document.createElement("span");
  header.className = "grammarHeader";
  const selfLink = document.createElement("a");
  selfLink.className = "self-link";
  selfLink.href = `#${pre.id}`;
  selfLink.textContent = label;
  header.append(selfLink);

  const copyButton = createCopyButton(".grammarHeader");
  header.append(copyButton);

  pre.prepend(header);
}

export async function run() {
  /** @type {NodeListOf<HTMLPreElement>} */
  const pres = document.querySelectorAll(
    "pre:is(.abnf, .ebnf, .bnf):not([data-no-grammar])"
  );
  if (!pres.length) return;

  insertStyle(css, {
    before: document.querySelector("head link, head > *:last-child"),
  });

  // A pre with several grammar classes is boxed once, as the first one listed in GRAMMARS.
  pres.forEach(pre => {
    const [lang, label] = /** @type {[string, string]} */ (
      [...GRAMMARS].find(([cls]) => pre.classList.contains(cls))
    );
    processGrammarBlock(pre, label, lang);
  });
}
