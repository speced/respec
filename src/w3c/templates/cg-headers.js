// @ts-check
/**
 * The header box of a Community Group specification using the redesign, i.e.
 * one whose `specStatus` is "CG-LIVING" or "CG-SNAPSHOT".
 *
 * cg-spec-assets' cg-metadata.js builds it into the `data-cg-region`
 * containers at load time. A container left empty renders as nothing.
 */

import { W3CDate, concatDate } from "../../core/utils.js";
import { getSpecSubTitleElem, l10n } from "./headers.js";
import { html } from "../../core/import-maps.js";
import showPeople from "../../core/templates/show-people.js";

const LIFECYCLE =
  "https://github.com/w3c/cg-program/blob/main/proposals/spec-lifecycle.md#maturity-stages";
export const COMMUNITY = "https://www.w3.org/community/";
const LIVING_V_SNAPSHOT =
  "https://github.com/w3c/cg-program/blob/main/beta-2026/w3c-programs.md#living-specification-v-snapshot";
const INCUBATION = "https://incubation.w3.org/";

const NO_SCRIPT = {
  livingSpec:
    "The address of the living specification and its last-edited date are loaded from the status metadata, which needs JavaScript.",
  thisSpec:
    "The address of this specification and its last-edited date are loaded from the status metadata, which needs JavaScript.",
  lastEdited:
    "The last-edited date is loaded from the status metadata, which needs JavaScript.",
  progress:
    "The progress towards standardization is loaded from the status metadata, which needs JavaScript.",
  browserSupport:
    "Browser support is loaded from the status metadata, which needs JavaScript.",
};

/**
 * An empty container for cg-metadata.js + no JavaScript fallback.
 *
 * @param {string} name
 * @param {string} noScriptText
 * @param {"div" | "li"} elementName
 */
export function createRegion(name, noScriptText, elementName = "div") {
  const message = document.createElement("p");
  message.className = "cg-metadata-unavailable";
  message.textContent = noScriptText;
  const fallback = document.createElement("noscript");
  fallback.append(message);

  const region = document.createElement(elementName);
  region.dataset.cgRegion = name;
  region.append(fallback);
  return region;
}

/**
 * Returns one of "draft", "transferred", "unmaintained", or "snapshot".
 * CG-SNAPSHOTS are considered "snapshot" variant.
 *
 * @param {Conf} conf
 */
export function cgVariant(conf) {
  if (conf.specStatus === "CG-SNAPSHOT") return "snapshot";
  return conf.cgMaturity ?? "draft";
}

/**
 * The address of the snapshots index for this specification, or null without
 * a short name to build it from.
 *
 * @param {Conf} conf
 * @returns {string | null}
 */
function snapshotsIndex(conf) {
  if (!conf.shortName) return null;
  const path = `specs/${encodeURIComponent(conf.shortName)}/snapshots/`;
  return new URL(path, INCUBATION).href;
}

/**
 * The address of the living specification.
 *
 * @param {Conf} conf
 * @returns {string | null}
 */
export function livingSpecAddress(conf) {
  if (!conf.shortName) return null;
  const path = `specs/${encodeURIComponent(conf.shortName)}/`;
  return new URL(path, INCUBATION).href;
}

/**
 * The address of this snapshot, or null when the document is not one, or when
 * there is no shortname or publication date.
 *
 * @param {Conf} conf
 * @returns {string | null}
 */
export function snapshotAddress(conf) {
  if (conf.specStatus !== "CG-SNAPSHOT") return null;
  if (!conf.shortName || !conf.publishDate) return null;
  const dated = `${conf.shortName}-${concatDate(conf.publishDate)}`;
  return new URL(`specs/${encodeURIComponent(dated)}/`, INCUBATION).href;
}

/**
 * The group incubating this specification, as a `[name, address]` pair.
 *
 * @param {Conf} conf
 * @returns {[string, string] | null}
 */
export function incubatingGroup(conf) {
  if (!conf.wg) return null;
  const wgName = Array.isArray(conf.wg) ? conf.wg[0] : conf.wg;
  const url = Array.isArray(conf.wgURI) ? conf.wgURI[0] : conf.wgURI;
  return [wgName, url ?? ""];
}

/**
 * The join page of the group.
 *
 * @param {Conf} conf
 * @returns {string | null}
 */
export function joinPageAddress(conf) {
  const { groupHomeURI } = conf;
  const home = Array.isArray(groupHomeURI) ? groupHomeURI[0] : groupHomeURI;
  if (!home) return null;
  return new URL("join", home.replace(/\/?$/, "/")).href;
}

/** @param {Conf} conf */
function transferredTo(conf) {
  const to = conf.transferredTo;
  if (!to) return "Another organization";
  if (typeof to === "string") return to;
  return to.url ? html`<a href="${to.url}">${to.name}</a>` : to.name;
}

/**
 * @param {Conf} conf
 * @param {Node | string} [endorsement]
 */
function snapshotFacts(conf, endorsement = "") {
  return html`<li>
      <strong
        >This document instance is archival and is not intended to
        change.</strong
      >
    </li>
    <li>
      It was published on
      <time class="dt-updated" datetime="${conf.dashDate}"
        >${W3CDate.format(conf.publishDate)}</time
      >.
    </li>
    ${
      conf.thisVersion
        ? html`<li>
            The address of this snapshot is
            <a href="${conf.thisVersion}">${conf.thisVersion}</a>.
          </li>`
        : ""
    }
    ${endorsement}`;
}

/**
 * @param {Conf} conf
 * @param {Node | string} [endorsement]
 */
function transferredFacts(conf, endorsement = "") {
  return html`<li>
      <strong
        >Rather than use or reference this specification, please consult the
        guidance of the organization to which the specification has been
        transferred.</strong
      >
    </li>
    <li>
      ${transferredTo(conf)} has taken up the work for standardization and so
      the W3C Community Group is no longer the “owner”.
    </li>
    ${endorsement}`;
}

/** @param {Node | string} [endorsement] */
function unmaintainedFacts(endorsement = "") {
  return html`<li><strong>Do not use or reference.</strong></li>
    ${endorsement}
    <li>
      If these circumstances change in the future, we will review our guidance.
    </li>`;
}

/** @param {Conf} conf */
function noticeBoxSnapshot(conf) {
  return html`<div class="box box--information" id="top-status-block">
    <h2>
      This is a <a href="${LIVING_V_SNAPSHOT}">snapshot</a> of an incubation
    </h2>
    <ul>
      ${snapshotFacts(
        conf,
        html`<li>
          This is a Community Group incubation and is not (yet) ready for
          standardization. This specification is not endorsed by W3C.
        </li>`
      )}
    </ul>
  </div>`;
}

/** @param {Conf} conf */
function noticeBoxTransferred(conf) {
  return html`<div class="box box--information" id="top-status-block">
    <h2>
      This specification has been
      <a href="${LIFECYCLE}">transferred</a>
    </h2>
    <ul>
      ${transferredFacts(
        conf,
        html`<li>This specification itself is not endorsed by W3C.</li>`
      )}
    </ul>
  </div>`;
}

/** The notice for a specification nobody is maintaining any more. */
function noticeBoxUnmaintained() {
  return html`<div class="box box--warning">
    <h2>
      This specification is no longer in development and is
      <a href="${LIFECYCLE}">unmaintained</a>
    </h2>
    <ul>
      ${unmaintainedFacts(
        html`<li>This specification is not endorsed by W3C.</li>`
      )}
    </ul>
  </div>`;
}

/**
 * The same notice again, at the foot, as the usage guidance of a document that
 * has no collected guidance to show. The heading repeats the one at the head
 * unlinked and in short form, the way the demo documents in cg-spec-assets do.
 *
 * A draft is not here: its guidance is collected data, and w3c/cg-sections
 * leaves a region for it instead.
 *
 * @param {Conf} conf
 */
export function repeatedNotice(conf) {
  switch (cgVariant(conf)) {
    case "snapshot":
      return html`<div class="box box--information">
        <h3>This is a snapshot</h3>
        <ul>
          ${snapshotFacts(conf)}
          <li>Updated usage guidance is in the latest version.</li>
          ${createRegion("living-spec", NO_SCRIPT.livingSpec, "li")}
        </ul>
      </div>`;
    case "transferred":
      return html`<div class="box box--information">
        <h3>This specification has been transferred</h3>
        <ul>
          ${transferredFacts(conf)}
        </ul>
      </div>`;
    case "unmaintained":
      return html`<div class="box box--warning">
        <h3>
          This specification is no longer in development and is unmaintained
        </h3>
        <ul>
          ${unmaintainedFacts()}
        </ul>
      </div>`;
    default:
      return "";
  }
}

/** The notice for a living specification still under development. */
function noticeBoxDraft() {
  return html`<div class="box box--information" id="top-status-block">
    <h2>
      This is a
      <a href="${LIVING_V_SNAPSHOT}">living specification</a>
    </h2>
    <ul>
      <li>
        The text of this specification and its status information are expected
        to change in place at this address.
      </li>
      ${createRegion("last-edited", NO_SCRIPT.lastEdited, "li")}
      <li>
        This is a Community Group incubation and is not (yet) ready for
        standardization. This specification is not endorsed by W3C.
      </li>
    </ul>
  </div>`;
}

/**
 * @param {Conf} conf
 * @param {"editors" | "formerEditors" | "authors"} propName
 * @param {string} singular
 * @param {string} plural
 */
function peopleList(conf, propName, singular, plural) {
  const people = conf[propName] ?? [];
  if (!people.length) return "";
  return html`<dl class="grid">
    <dt>${people.length > 1 ? plural : singular}</dt>
    ${showPeople(conf, propName)}
  </dl>`;
}

/**
 * The notice depending on the type of CG spec
 *
 * @param {Conf} conf
 */
function noticeBox(conf) {
  switch (cgVariant(conf)) {
    case "snapshot":
      return noticeBoxSnapshot(conf);
    case "transferred":
      return noticeBoxTransferred(conf);
    case "unmaintained":
      return noticeBoxUnmaintained();
    default:
      return noticeBoxDraft();
  }
}

/**
 * Where to go for what this document does not carry. A snapshot points at the
 * living specification; a living specification points at its own foot.
 *
 * @param {Conf} conf
 */
function whereToLook(conf) {
  const isSnapshot = cgVariant(conf) === "snapshot";
  const snapshots = snapshotsIndex(conf);
  const livingSpec = createRegion(
    "living-spec",
    isSnapshot ? NO_SCRIPT.livingSpec : NO_SCRIPT.thisSpec,
    "li"
  );
  return html`<div class="box box--information-alt">
    <h2>
      ${
        isSnapshot
          ? "Visit the living specification for the latest updates on this incubation"
          : "This document has the latest updates on this incubation"
      }
    </h2>
    <ul>
      ${livingSpec}
      ${
        snapshots
          ? html`<li>
              <a href="${snapshots}">Snapshots of this specification</a>
            </li>`
          : ""
      }
      ${
        cgVariant(conf) === "draft"
          ? html`<li>
              <a href="#cg-get-involved"
                >Get involved to support this incubation</a
              >
            </li>`
          : ""
      }
    </ul>
  </div>`;
}

/**
 * @param {Conf} conf
 * @param {NodeListOf<ChildNode> | undefined} titleNodes
 */
function copyright(conf, titleNodes) {
  const [wgName, wgURL] = incubatingGroup(conf) ?? ["", ""];
  const isFinal = cgVariant(conf) === "snapshot";
  const agreement = isFinal
    ? html`<a href="https://www.w3.org/community/about/agreements/fsa/"
          >W3C Community Final Specification Agreement (FSA)</a
        >. A human-readable
        <a href="https://www.w3.org/community/about/agreements/fsa-deed/"
          >summary</a
        >
        is available.`
    : html`<a href="https://www.w3.org/community/about/agreements/cla/"
          >W3C Community Contributor License Agreement (CLA)</a
        >. A human-readable
        <a href="https://www.w3.org/community/about/agreements/cla-deed/"
          >summary</a
        >
        is available.`;
  return html`<p class="copyright">
    <a href="https://www.w3.org/policies/#copyright">Copyright</a> &copy;
    ${conf.copyrightStart ? `${conf.copyrightStart}-` : ""}${conf.publishYear}
    ${
      conf.additionalCopyrightHolders
        ? html` ${[conf.additionalCopyrightHolders]} &amp; `
        : ""
    }
    the Contributors to the ${titleNodes} Specification, published by the
    <a href="${wgURL}">W3C ${wgName}</a> under the ${agreement}
  </p>`;
}

function chevronIcon() {
  return html`<svg
    class="icon"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      d="M13.1717 12.0007L8.22192 7.05093L9.63614 5.63672L16.0001 12.0007L9.63614 18.3646L8.22192 16.9504L13.1717 12.0007Z"
    ></path>
  </svg>`;
}

/**
 * @param {Conf} conf
 * @param {{ multipleAlternates: boolean; alternatesHTML: unknown }} _options
 */
export default (conf, _options) => {
  const existingCopyright = document.querySelector(".copyright");
  if (existingCopyright) existingCopyright.remove();

  const group = incubatingGroup(conf);
  const specTitleElem = document.querySelector("h1.title");
  const specTitleElemClone = specTitleElem?.cloneNode(true);
  const variant = cgVariant(conf);
  if (specTitleElem && variant !== "snapshot") {
    const label = variant[0].toUpperCase() + variant.slice(1);
    specTitleElem.append(
      " ",
      html`<a class="link--button link--button--tag" href="${LIFECYCLE}"
        >${label}${chevronIcon()}</a
      >`
    );
  }

  return html`<div class="box box--head">
    ${specTitleElem} ${getSpecSubTitleElem(conf)}
    ${
      group
        ? html`<dl class="grid">
            <dt>Incubation by:</dt>
            <dd><a href="${group[1]}">${group[0]}</a></dd>
          </dl>`
        : ""
    }
    ${noticeBox(conf)}
    ${
      variant === "draft"
        ? html`${createRegion("progress", NO_SCRIPT.progress)}
          ${createRegion("browser-support", NO_SCRIPT.browserSupport)}`
        : ""
    }
    ${whereToLook(conf)}
    ${peopleList(conf, "editors", l10n.editor, l10n.editors)}
    ${peopleList(conf, "formerEditors", l10n.former_editor, l10n.former_editors)}
    ${peopleList(conf, "authors", l10n.author, l10n.authors)}
    ${
      existingCopyright
        ? existingCopyright
        : copyright(conf, specTitleElemClone?.childNodes)
    }
  </div>`;
};
