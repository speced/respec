// @ts-check
/**
 * Linter rule "warn-local-ref".
 * Warns about href's that link to nonexistent id's in a spec
 */
import { getIntlData, joinAnd, showWarning, toMDCode } from "../utils.js";

const ruleName = "local-refs-exist";
export const name = "core/linter-rules/local-refs-exist";

/**
 * @satisfies {Record<string, {
 *  msg: string,
 *  hint: (targets: string) => string}
 * >}
 */
const localizationStrings = {
  en: {
    msg: "Broken local reference found in document.",
    hint(targets) {
      return `Please update the following link fragments: ${targets}.`;
    },
  },
  cs: {
    msg: "V dokumentu byla nalezena nefunkční lokální reference.",
    hint(targets) {
      return `Opravte prosím uvedené odkazy: ${targets}.`;
    },
  },
};
const l10n = getIntlData(localizationStrings);

/**
 * @param {Conf} conf
 */
export function run(conf) {
  // @ts-expect-error -- LintConfig can be false; ?. only short-circuits null/undefined in TS
  if (!conf.lint?.[ruleName]) {
    return;
  }

  /** @type {NodeListOf<HTMLAnchorElement>} */
  const elems = document.querySelectorAll("a[href^='#']");
  const offendingElements = [...elems].filter(isBrokenHyperlink);
  if (offendingElements.length) {
    // Dedupe the escaped code spans, so fragments that escape to the same text appear once.
    const targets = new Set(
      offendingElements.map(el =>
        // The selector above guarantees every offending anchor has an href.
        toMDCode(/** @type {string} */ (el.getAttribute("href")))
      )
    );
    const hint = l10n.hint(joinAnd([...targets]));
    showWarning(l10n.msg, name, {
      hint,
      elements: offendingElements,
    });
  }
}

/**
 * @param {HTMLAnchorElement} elem
 */
function isBrokenHyperlink(elem) {
  const id = elem.getAttribute("href")?.substring(1);
  if (!id) return;
  const doc = elem.ownerDocument;
  return !doc.getElementById(id) && !doc.getElementsByName(id).length;
}
