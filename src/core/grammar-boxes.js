// @ts-check
import { addHashId } from "./utils.js";
import { createCopyButton } from "./clipboard.js";
import css from "../styles/grammar.css.js";
import { html } from "./import-maps.js";
import { insertStyle } from "./insert-style.js";

export const name = "core/grammar-boxes";

// A pre with several of these classes is boxed once, as the first one listed here.
const GRAMMARS = ["abnf", "ebnf", "bnf"];

export async function run() {
  /** @type {NodeListOf<HTMLPreElement>} */
  const pres = document.querySelectorAll(
    "pre:is(.abnf, .ebnf, .bnf):not([data-no-grammar])"
  );
  if (!pres.length) return;

  insertStyle(css, {
    before: document.querySelector("head link, head > *:last-child"),
  });

  for (const pre of pres) {
    const lang = /** @type {string} */ (
      GRAMMARS.find(cls => pre.classList.contains(cls))
    );
    addHashId(pre, `${lang}-block`);

    // core/highlight only picks up `pre > code`. Reuse an authored wrapper and
    // move the original nodes so ids, links and dfns survive.
    let code = pre.querySelector(":scope > code");
    if (!code) {
      code = document.createElement("code");
      code.append(...pre.childNodes);
    }
    code.classList.add(lang);

    const header = html`<span class="grammarHeader"
      ><a class="self-link" href="${`#${pre.id}`}"
        >${lang.toUpperCase()}</a
      ></span
    >`;
    header.append(createCopyButton(".grammarHeader"));

    pre.replaceChildren(header, code);
    pre.classList.add("def", "highlight");
  }
}
