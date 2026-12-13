// @ts-check
import { docLink, getIntlData, showError, showWarning } from "../utils.js";
import { profiles, resolvedByXref } from "../xref.js";

const ruleName = "prefer-xref";
export const name = "core/linter-rules/prefer-xref";

/** @satisfies {Record<string, { msg(specKey: string): string; readonly hint: string }>} */
const localizationStrings = {
  en: {
    msg(specKey) {
      return `Spec \`${specKey}\` is available in xref. Consider using shorthand syntax (e.g. \`[= term =]\`) instead of \`data-cite="${specKey}#…"\`.`;
    },
    get hint() {
      return docLink`Using ${"[xref]"} shorthand syntax is shorter, spec-version-agnostic, and lets ReSpec verify the term exists. To silence this warning for a specific element, add \`class="lint-ignore"\`. To disable this rule entirely, set \`lint: { "${ruleName}": false }\` in your \`respecConfig\`.`;
    },
  },
  cs: {
    msg(specKey) {
      return `Specifikace \`${specKey}\` je dostupná v xref. Zvažte použití zkráceného zápisu (např. \`[= pojem =]\`) místo \`data-cite="${specKey}#…"\`.`;
    },
    get hint() {
      return docLink`Zkrácený zápis ${"[xref]"} je kratší, nezávislý na verzi specifikace a umožňuje ReSpecu ověřit existenci pojmu. Pro potlačení tohoto varování u konkrétního prvku přidejte \`class="lint-ignore"\`. Pro úplné vypnutí pravidla nastavte \`lint: { "${ruleName}": false }\` ve vašem \`respecConfig\`.`;
    },
  },
};
const l10n = getIntlData(localizationStrings);

/**
 * @param {Conf["xref"]} xref
 * @returns {Set<string>} Upper-cased spec keys, empty when xref is off or `true`.
 */
function getXrefSpecSet(xref) {
  if (!xref || xref === true) return new Set();
  const { profile, specs } = Array.isArray(xref)
    ? { profile: undefined, specs: xref }
    : typeof xref === "string"
      ? { profile: xref, specs: [] }
      : /** @type {{ profile?: string; specs?: string[] }} */ (xref);
  const profileSpecs =
    (profile &&
      /** @type {Record<string, string[]>} */ (profiles)[
        profile.toLowerCase()
      ]) ||
    [];
  return new Set([...profileSpecs, ...(specs || [])].map(s => s.toUpperCase()));
}

/**
 * @param {Conf} conf
 */
export function run(conf) {
  // @ts-expect-error -- ruleName is not in the LintConfig index signature
  const setting = conf.lint?.[ruleName];
  if (!setting) return;

  const xrefSpecSet = getXrefSpecSet(conf.xref);
  if (!xrefSpecSet.size) return;

  // Direct "SPEC#frag" citations are matched as they always were. core/data-cite
  // has already split an inherited "#frag" into data-cite-frag, so match that
  // too, but not links xref resolved, [[[SPEC#id]]] section
  // links (data-matched-text), the anchor data-cite wraps around a dfn's text,
  // or the copies of generated links that core/webidl-index makes (they lose
  // their resolvedByXref entry when cloned).
  /** @type {NodeListOf<HTMLElement>} */
  const elems = document.querySelectorAll(
    "a[data-cite*='#']:not(.lint-ignore)," +
      "a[data-cite][data-cite-frag]:not([data-cite-frag=''],.lint-ignore,[data-matched-text],dfn.externalDFN>a,#actual-idl-index *)"
  );

  /** @type {Map<string, HTMLElement[]>} */
  const offenders = new Map();

  elems.forEach(elem => {
    if (resolvedByXref.has(elem)) return;
    const rawCite = /** @type {string} */ (elem.dataset.cite);
    const specKey = rawCite.replace(/^[?!]/, "").split(/[/#]/)[0].toUpperCase();
    if (!xrefSpecSet.has(specKey)) return;

    const group = offenders.get(specKey) ?? [];
    group.push(elem);
    offenders.set(specKey, group);
  });

  const logger = setting === "error" ? showError : showWarning;
  offenders.forEach((elements, specKey) => {
    logger(l10n.msg(specKey), name, {
      hint: l10n.hint,
      elements,
    });
  });
}
