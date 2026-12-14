// @ts-check
// Module core/link-to-dfn
// Gives definitions in definitionMap IDs and links <a> tags
// to the matching definitions.
import {
  CaseInsensitiveMap,
  addId,
  docLink,
  getDfnTitles,
  getIntlData,
  getLinkTargets,
  regExpEscape,
  showError,
  showWarning,
  wrapInner,
} from "./utils.js";
import { THIS_SPEC, toCiteDetails } from "./data-cite.js";
import { definitionMap } from "./dfn-map.js";

export const name = "core/link-to-dfn";

/** @type {HTMLElement[]} */
export const possibleExternalLinks = [];

const localizationStrings = {
  en: {
    /**
     * @param {string} title
     */
    duplicateMsg(title) {
      return `Duplicate definition(s) of '${title}'`;
    },
    duplicateTitle: "This is defined more than once in the document.",
  },
  ja: {
    /**
     * @param {string} title
     */
    duplicateMsg(title) {
      return `'${title}' の重複定義`;
    },
    duplicateTitle: "この文書内で複数回定義されています．",
  },
  de: {
    /**
     * @param {string} title
     */
    duplicateMsg(title) {
      return `Mehrfache Definition von '${title}'`;
    },
    duplicateTitle:
      "Das Dokument enthält mehrere Definitionen dieses Eintrags.",
  },
  zh: {
    /**
     * @param {string} title
     */
    duplicateMsg(title) {
      return `'${title}' 的重复定义`;
    },
    duplicateTitle: "在文档中有重复的定义。",
  },
  cs: {
    /**
     * @param {string} title
     */
    duplicateMsg(title) {
      return `Duplicitní definice '${title}'`;
    },
    duplicateTitle: "Toto je v dokumentu definováno vícekrát.",
  },
};
const l10n = getIntlData(localizationStrings);

/**
 * @param {Conf} conf
 */
export async function run(conf) {
  const titleToDfns = mapTitleToDfns();
  /** @type {HTMLAnchorElement[]} */
  const badLinks = [];

  /** @type {NodeListOf<HTMLAnchorElement>} */
  const localAnchors = document.querySelectorAll(
    "a[data-cite='']:not([data-no-link-to-dfn]), a:not([href]):not([data-cite]):not([data-no-link-to-dfn]):not(.logo):not(.externalDFN)"
  );
  for (const anchor of localAnchors) {
    if (!anchor.dataset?.linkType && anchor.dataset?.xrefType) {
      possibleExternalLinks.push(anchor);
      continue;
    }
    const dfn = findMatchingDfn(anchor, titleToDfns);
    if (dfn) {
      const foundLocalMatch = processAnchor(anchor, dfn, titleToDfns);
      if (!foundLocalMatch) {
        possibleExternalLinks.push(anchor);
      }
    } else {
      if (anchor.dataset.cite === "") {
        badLinks.push(anchor);
      } else {
        possibleExternalLinks.push(anchor);
      }
    }
  }

  showLinkingError(badLinks);

  // This needs to run before core/xref adds its data-cite and updates
  // conf.normativeReferences and conf.informativeReferences.
  updateReferences(conf);

  if (!conf.xref) {
    showLinkingError(possibleExternalLinks);
  }
}

/** @type {CaseInsensitiveMap<Map<string, Map<string, HTMLElement>>>} */
let slashAliases = new CaseInsensitiveMap();

function mapTitleToDfns() {
  /** @type {CaseInsensitiveMap<Map<string, Map<string, HTMLElement>>>} */
  const titleToDfns = new CaseInsensitiveMap();
  const slashKeys = [];
  for (const key of definitionMap.keys()) {
    const { result, duplicates } = collectDfns(key);
    titleToDfns.set(key, result);
    const slash = key.lastIndexOf("/");
    if (slash > 0 && slash < key.length - 1) slashKeys.push(key);
    if (duplicates.length > 0) {
      showError(l10n.duplicateMsg(key), name, {
        title: l10n.duplicateTitle,
        elements: duplicates,
      });
    }
  }
  // `data-lt="script/src"` also defines `src` for `script`. Aliases live apart
  // from titleToDfns so they never stop or widen a search for a link without a slash.
  slashAliases = new CaseInsensitiveMap();
  for (const key of slashKeys) {
    const typeMap = titleToDfns.get(key)?.get("");
    if (!typeMap) continue;
    const shortTitle = key.slice(key.lastIndexOf("/") + 1);
    const byFor = slashAliases.get(shortTitle) ?? new Map();
    slashAliases.set(shortTitle, byFor);
    for (const [scope, authored] of authoredScopes(key)) {
      const types = new Map();
      for (const [type, dfn] of typeMap) {
        if (authored === null || authored.has(dfn)) types.set(type, dfn);
      }
      if (authored && !types.has("idl")) {
        // typeMap's idl may point at a dfn of another spelling: rebuild it, last one wins.
        for (const dfn of definitionMap.get(key) ?? []) {
          const { dfnType = "dfn" } = dfn.dataset;
          if (
            authored.has(dfn) &&
            ("idl" in dfn.dataset || dfnType !== "dfn")
          ) {
            types.set("idl", dfn);
          }
        }
      }
      const existing = byFor.get(scope) ?? new Map();
      for (const [type, dfn] of types) {
        if (!existing.has(type)) existing.set(type, dfn);
      }
      byFor.set(scope, existing);
    }
  }
  return titleToDfns;
}

/**
 * Maps each scope spelling of an unscoped "scope/title" key to the dfns that
 * wrote it. The lowercase scope maps to null (any dfn) so a lowercase
 * data-link-for keeps matching.
 * @param {string} key lowercase "scope/title" key of definitionMap
 * @returns {Map<string, Set<HTMLElement> | null>}
 */
function authoredScopes(key) {
  /** @type {Map<string, Set<HTMLElement> | null>} */
  const scopes = new Map([[key.slice(0, key.lastIndexOf("/")), null]]);
  for (const dfn of definitionMap.get(key) ?? []) {
    if (dfn.dataset.dfnFor) continue;
    for (const title of getDfnTitles(dfn)) {
      if (title.toLowerCase() !== key) continue;
      const scope = title.slice(0, title.lastIndexOf("/"));
      if (scopes.get(scope) === null) continue;
      if (!scopes.has(scope)) scopes.set(scope, new Set());
      scopes.get(scope)?.add(dfn);
    }
  }
  return scopes;
}

/**
 * @param {string} title
 */
function collectDfns(title) {
  /** @type {Map<string, Map<string, HTMLElement>>} */
  const result = new Map();
  const duplicates = [];
  for (const dfn of definitionMap.get(title) ?? []) {
    const { dfnType = "dfn" } = dfn.dataset;
    const dfnFors = dfn.dataset.dfnFor?.split(",").map(s => s.trim()) ?? [""];
    for (const dfnFor of dfnFors) {
      // check for potential duplicate definition
      if (result.has(dfnFor) && result.get(dfnFor)?.has(dfnType)) {
        const oldDfn = result.get(dfnFor)?.get(dfnType);
        // We want <dfn> definitions to take precedence over
        // definitions from WebIDL. WebIDL definitions wind
        // up as <span>s instead of <dfn>.
        const oldIsDfn = oldDfn?.localName === "dfn";
        const newIsDfn = dfn.localName === "dfn";
        const isSameDfnType = dfnType === (oldDfn?.dataset.dfnType || "dfn");
        const isSameDfnFor =
          (!dfnFor && !oldDfn?.dataset.dfnFor) ||
          oldDfn?.dataset.dfnFor
            ?.split(",")
            .map(s => s.trim())
            .includes(dfnFor);
        if (oldIsDfn && newIsDfn && isSameDfnType && isSameDfnFor) {
          duplicates.push(dfn);
          continue;
        }
      }
      if (!result.has(dfnFor)) {
        result.set(dfnFor, new Map());
      }
      result.get(dfnFor)?.set(dfnType, dfn);
      // We register non-dfn terms under the generic "idl" type as well
      // for backwards-compatibility
      if ("idl" in dfn.dataset || dfnType !== "dfn") {
        result.get(dfnFor)?.set("idl", dfn);
      }
      addId(dfn, "dfn", title);
    }
  }

  return { result, duplicates };
}

/**
 * Find a potentially matching <dfn> for given anchor.
 * @param {HTMLAnchorElement} anchor
 * @param {ReturnType<typeof mapTitleToDfns>} titleToDfns
 */
function findMatchingDfn(anchor, titleToDfns) {
  const { linkType } = anchor.dataset;
  const types = linkType ? linkType.split("|") : [];
  /** @param {Map<string, HTMLElement> | undefined} byType @param {boolean} isScoped @param {boolean} [isSplit] */
  const exact = (byType, isScoped, isSplit = false) => {
    if (!byType) return undefined;
    for (const type of types) {
      if (byType.get(type)) return byType.get(type);
    }
    if (linkType) return undefined;
    // Assumption: if it's for something, it's more likely IDL.
    const dfn = byType.get(isScoped ? "idl" : "dfn") || byType.get("idl");
    return dfn || (isSplit ? byType.get("dfn") : undefined);
  };
  /** @param {string} title */
  const split = title => {
    const slash = title.lastIndexOf("/");
    if (slash < 1 || slash === title.length - 1) return undefined;
    return { for: title.slice(0, slash), title: title.slice(slash + 1) };
  };
  // "script/src" also means title "src" for "script", tried right after the
  // literal title. A slash title's dot-split targets come after that, and
  // dot-split or possessive targets are never split themselves.
  const authoredTitles = getDfnTitles(anchor);
  /** @param {{for: string, title: string}} target */
  const dotSource = target =>
    authoredTitles.find(title => {
      const parts = title.split(".");
      return (
        parts.length === 2 &&
        parts[0] === target.for &&
        parts[1] === target.title
      );
    });
  const all = getLinkTargets(anchor);
  const literals = all.filter(target => dotSource(target) === undefined);
  const linkTargets = all.flatMap(target => {
    const source = dotSource(target);
    if (source !== undefined) {
      return source.includes("/") ? [] : [target];
    }
    const index = literals.indexOf(target);
    if (literals[index + 1]?.title === target.title) return [target];
    if (!authoredTitles.includes(target.title)) return [target];
    const scoped = split(target.title);
    const dotSplit = all
      .filter(
        other => dotSource(other) === target.title && target.title.includes("/")
      )
      .map(other => ({ ...other, isDotSplit: true }));
    return [
      target,
      ...(scoped ? [{ ...scoped, parent: target.title }] : []),
      ...dotSplit,
    ];
  });
  // A literal slash title that exists with the wrong type still lets its own
  // titles and its own scoped form be tried, but nothing after them.
  let blockedTitle;
  for (const target of linkTargets) {
    const parent = "parent" in target ? target.parent : undefined;
    if (
      blockedTitle &&
      target.title !== blockedTitle &&
      parent !== blockedTitle
    ) {
      return undefined;
    }
    const byType = titleToDfns.get(target.title)?.get(target.for);
    const isScoped = target.for !== "";
    const alias = parent
      ? undefined
      : slashAliases.get(target.title)?.get(target.for);
    const dfn =
      exact(byType, isScoped, !!parent) ??
      exact(alias, true) ??
      (linkType ? (byType?.get("dfn") ?? alias?.get("dfn")) : undefined);
    if (dfn) return dfn;
    if (!byType || parent) continue;
    if (!split(target.title)) return undefined;
    if ("isDotSplit" in target) continue;
    blockedTitle = target.title;
  }
}

/**
 * @param {HTMLAnchorElement} anchor
 * @param {HTMLElement} dfn
 * @param {ReturnType<typeof mapTitleToDfns>} titleToDfns
 */
function processAnchor(anchor, dfn, titleToDfns) {
  let noLocalMatch = false;
  const { linkFor } = anchor.dataset;
  const { dfnFor } = dfn.dataset;
  if (dfn.dataset.cite) {
    anchor.dataset.cite = dfn.dataset.cite;
  } else if (
    linkFor &&
    !titleToDfns.get(linkFor) &&
    dfnFor &&
    !dfnFor
      .split(",")
      .map(s => s.trim())
      .includes(linkFor)
  ) {
    noLocalMatch = true;
  } else if (dfn.classList.contains("externalDFN")) {
    // data-lt[0] serves as unique id for the dfn which this element references
    const lt = dfn.dataset.lt ? dfn.dataset.lt.split("|") : [];
    anchor.dataset.lt = lt[0] || dfn.textContent;
    noLocalMatch = true;
  } else if (anchor.dataset.idl !== "partial") {
    anchor.href = `#${dfn.id}`;
    anchor.classList.add("internalDFN");
  } else {
    noLocalMatch = true;
  }
  if (!anchor.hasAttribute("data-link-type")) {
    anchor.dataset.linkType = "idl" in dfn.dataset ? "idl" : "dfn";
  }
  if (isCode(dfn)) {
    wrapAsCode(anchor, dfn);
  }
  return !noLocalMatch;
}

/**
 * Check if a definition is a code
 * @param {HTMLElement} dfn a definition
 */
function isCode(dfn) {
  if (dfn.closest("code,pre")) {
    return true;
  }
  // Note that childNodes.length === 1 excludes
  // definitions that have either other text, or other
  // whitespace, inside the <dfn>.
  if (dfn.childNodes.length !== 1) {
    return false;
  }
  const [first] = /** @type {NodeListOf<HTMLElement>} */ (dfn.childNodes);
  return first.localName === "code";
}

/**
 * Wrap links by <code>.
 * @param {HTMLAnchorElement} anchor a link
 * @param {HTMLElement} dfn a definition
 */
function wrapAsCode(anchor, dfn) {
  // only add code to IDL when the definition matches
  const term = anchor.textContent.trim();
  const isIDL = dfn.dataset.hasOwnProperty("idl");
  const needsCode = shouldWrapByCode(anchor) && shouldWrapByCode(dfn, term);
  if (!isIDL || needsCode) {
    wrapInner(anchor, document.createElement("code"));
  }
}

/**
 * @param {HTMLElement} elem
 * @param {string} term
 */
function shouldWrapByCode(elem, term = "") {
  switch (elem.localName) {
    case "a":
      if (!elem.querySelector("code")) {
        return true;
      }
      break;
    default: {
      const { dataset } = elem;
      if (elem.textContent.trim() === term) {
        return true;
      } else if (dataset.title === term) {
        return true;
      } else if (dataset.lt || dataset.localLt) {
        const terms = [];
        if (dataset.lt) {
          terms.push(...dataset.lt.split("|"));
        }
        if (dataset.localLt) {
          terms.push(...dataset.localLt.split("|"));
        }
        return terms.includes(term);
      }
    }
  }
  return false;
}

/**
 * @param {HTMLElement[]} elems
 */
function showLinkingError(elems) {
  elems.forEach(elem => {
    const msg = `Found linkless \`<a>\` element with text "${elem.textContent}" but no matching \`<dfn>\``;
    const title = "Linking error: no matching `<dfn>`";
    // Check if the link is inside a data-link-for section — a common footgun
    // where [=global-term=] gets scoped to the interface and fails.
    const scopedSection = /** @type {HTMLElement | null} */ (
      elem.closest("[data-link-for]")
    );
    const scopingNote = scopedSection
      ? ` This link is inside a \`data-link-for="${scopedSection.dataset.linkFor}"\` section — \`[=term=]\` links are scoped to that context. To link to a global concept instead, either add \`data-link-for=""\` on this \`<a>\` or move it outside the scoped section.`
      : "";
    const hint = `Add a matching \`<dfn>\` element, ${docLink`use ${"[data-cite]"} to link to an external definition, or enable ${"[xref]"} for automatic cross-spec linking.`}${scopingNote}`;
    showWarning(msg, name, { title, hint, elements: [elem] });
  });
}

/**
 * Update references due to `data-cite` attributes.
 *
 * Also, make sure self-citing doesn't cause current document getting added to
 * bibliographic references section.
 * @param {Conf} conf
 */
function updateReferences(conf) {
  const { shortName = "" } = conf;
  // Build the regex only when shortName is non-empty. An empty shortName would
  // produce a degenerate regex that corrupts all data-cite values — e.g.
  // turning "HTML" into "__SPEC__HTML".
  // https://regex101.com/r/rsZyIJ/5
  const regex = shortName
    ? new RegExp(String.raw`^([?!])?${regExpEscape(shortName)}\b([^-])`, "i")
    : null;

  /** @type {NodeListOf<HTMLElement>} */
  const elems = document.querySelectorAll(
    "dfn[data-cite]:not([data-cite='']), a[data-cite]:not([data-cite=''])"
  );
  for (const elem of elems) {
    if (regex) {
      elem.dataset.cite = (elem.dataset.cite ?? "").replace(
        regex,
        `$1${THIS_SPEC}$2`
      );
    }
    const { key, isNormative } = toCiteDetails(elem);
    if (key === THIS_SPEC) continue;

    if (!isNormative && !conf.normativeReferences.has(key)) {
      conf.informativeReferences.add(key);
    } else {
      conf.normativeReferences.add(key);
      conf.informativeReferences.delete(key);
    }
  }
}
