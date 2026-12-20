// @ts-check
// Module core/link-to-dfn
// Gives definitions in definitionMap IDs and links <a> tags
// to the matching definitions.
import {
  CaseInsensitiveMap,
  addId,
  docLink,
  getIntlData,
  getLinkTargets,
  norm,
  regExpEscape,
  showError,
  showWarning,
  wrapInner,
} from "./utils.js";
import { THIS_SPEC, toCiteDetails } from "./data-cite.js";
import { definitionMap } from "./dfn-map.js";
import { sub } from "./pubsubhub.js";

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
  const headingAliases = mapLocalTermsToHeadings();
  /** @type {[HTMLAnchorElement, HTMLElement][]} */
  const headingLinks = [];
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
      continue;
    }
    const heading = findMatchingHeading(anchor, headingAliases);
    if (heading) {
      anchor.classList.add("internalDFN");
      anchor.dataset.linkType ??= "dfn";
      headingLinks.push([anchor, heading]);
    } else {
      if (anchor.dataset.cite === "") {
        badLinks.push(anchor);
      } else {
        possibleExternalLinks.push(anchor);
      }
    }
  }

  showLinkingError(badLinks);

  // core/sections can still wrap a heading in a new <section>, and
  // core/structure and core/id-headers give out ids in document order. Taking
  // an id here would steal it from an earlier section with the same title, so
  // the links are filled in right after core/id-headers, from the ids it chose,
  // and before core/list-sorter clones them or core/anchor-expander needs them.
  if (headingLinks.length) {
    sub(
      "toc",
      () => {
        // core/structure never sets heading ids, so any id here was authored.
        const withOwnId = new WeakSet(
          [...mapLocalTermsToHeadings().values()].filter(h => h.id)
        );
        sub("heading-ids", () => linkToHeadings(headingLinks, withOwnId), {
          once: true,
        });
      },
      { once: true }
    );
  }

  // This needs to run before core/xref adds its data-cite and updates
  // conf.normativeReferences and conf.informativeReferences.
  updateReferences(conf);

  if (!conf.xref) {
    showLinkingError(possibleExternalLinks);
  }
}

function mapTitleToDfns() {
  /** @type {CaseInsensitiveMap<Map<string, Map<string, HTMLElement>>>} */
  const titleToDfns = new CaseInsensitiveMap();
  for (const key of definitionMap.keys()) {
    const { result, duplicates } = collectDfns(key);
    titleToDfns.set(key, result);
    if (duplicates.length > 0) {
      showError(l10n.duplicateMsg(key), name, {
        title: l10n.duplicateTitle,
        elements: duplicates,
      });
    }
  }
  return titleToDfns;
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
 * Headings are kept out of definitionMap, so a <dfn> always wins over a
 * heading, and core/webidl never mistakes a heading for an IDL definition.
 */
function mapLocalTermsToHeadings() {
  /** @type {CaseInsensitiveMap<HTMLElement>} */
  const headingAliases = new CaseInsensitiveMap();
  /** @type {NodeListOf<HTMLElement>} */
  const headings = document.querySelectorAll(
    ":is(h1, h2, h3, h4, h5, h6)[data-local-lt]"
  );
  for (const heading of headings) {
    if (heading.closest("del")) continue;
    // Only the local terms: registering the heading text too would make every
    // heading a link target, capturing [=term=] links meant for xref.
    const terms = (heading.dataset.localLt ?? "")
      .split("|")
      .map(norm)
      .filter(Boolean);
    for (const term of terms) {
      if (!headingAliases.has(term)) headingAliases.set(term, heading);
    }
  }
  return headingAliases;
}

/**
 * @param {HTMLAnchorElement} anchor
 * @param {CaseInsensitiveMap<HTMLElement>} headingAliases
 */
function findMatchingHeading(anchor, headingAliases) {
  const { linkType } = anchor.dataset;
  if (linkType && !linkType.split("|").includes("dfn")) return;
  // Heading aliases are global terms: [=Other/API=] or a link inside a
  // data-link-for section must not fall back to them. data-link-for="" opts out.
  const scope = anchor.closest("[data-link-for]");
  if (scope instanceof HTMLElement && scope.dataset.linkFor) return;
  const target = getLinkTargets(anchor).find(
    target => !target.for && headingAliases.has(target.title)
  );
  return target ? headingAliases.get(target.title) : undefined;
}

/**
 * Point each link at the id the heading's self-link and the table of contents
 * use. This mirrors core/id-headers: an authored heading id wins, otherwise the
 * id of the element that contains the heading.
 * @param {[HTMLAnchorElement, HTMLElement][]} headingLinks
 * @param {WeakSet<HTMLElement>} withOwnId headings that had an authored id
 */
function linkToHeadings(headingLinks, withOwnId) {
  const headingAliases = mapLocalTermsToHeadings();
  for (const [anchor] of headingLinks) {
    const heading = findMatchingHeading(anchor, headingAliases);
    if (!heading) continue;
    let container = heading.parentElement;
    if (container?.classList.contains("header-wrapper")) {
      container = container.parentElement;
    }
    const id = withOwnId.has(heading)
      ? heading.id
      : container?.id || addId(heading, "", heading.textContent);
    anchor.href = `#${id}`;
  }
}

/**
 * Find a potentially matching <dfn> for given anchor.
 * @param {HTMLAnchorElement} anchor
 * @param {ReturnType<typeof mapTitleToDfns>} titleToDfns
 */
function findMatchingDfn(anchor, titleToDfns) {
  const linkTargets = getLinkTargets(anchor);
  const target = linkTargets.find(
    target =>
      titleToDfns.has(target.title) &&
      titleToDfns.get(target.title)?.has(target.for)
  );
  if (!target) return;

  const dfnsByType = titleToDfns.get(target.title)?.get(target.for);
  const { linkType } = anchor.dataset;
  if (linkType) {
    for (const type of linkType.split("|")) {
      if (dfnsByType?.get(type)) {
        return dfnsByType.get(type);
      }
    }
    return dfnsByType?.get("dfn");
  } else {
    // Assumption: if it's for something, it's more likely IDL.
    const type = target.for ? "idl" : "dfn";
    return dfnsByType?.get(type) || dfnsByType?.get("idl");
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
  const first = dfn.firstElementChild;
  return (
    first?.localName === "code" &&
    !first.nextElementSibling &&
    dfn.textContent.trim() === first.textContent.trim()
  );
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
  // A link that already holds <code>, such as [=`term`=], must not get a second one.
  const needsCode =
    shouldWrapByCode(anchor) && (!isIDL || shouldWrapByCode(dfn, term));
  if (needsCode) {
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
    ? new RegExp(String.raw`^([?!])?${regExpEscape(shortName)}\b([^-]|$)`, "i")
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
