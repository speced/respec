/**
 * This module handles the creation of the h1#title of a spec and
 * makes sure the <title> always matches the h1.
 *
 * If no h1#title is included, then the <title> becomes the h1#title.
 *
 * When a h1#title is included, it always takes precedence over the
 * <title> of a spec. An error will be displayed in case of
 * any mismatch.
 *
 */

import { addId, getIntlData, norm, showError, showWarning } from "./utils.js";
import { html } from "./import-maps.js";
export const name = "core/title";

const localizationStrings = {
  en: {
    default_title: "No Title",
  },
  de: {
    default_title: "Kein Titel",
  },
  zh: {
    default_title: "无标题",
  },
  cs: {
    default_title: "Bez názvu",
  },
  fr: {
    default_title: "Sans titre",
  },
};

const l10n = getIntlData(localizationStrings);

export function run(conf) {
  /** @type {HTMLElement} */
  const h1Elem = document.querySelector("h1#title") || html`<h1></h1>`;

  // check existing element is ok to use
  if (h1Elem.isConnected && h1Elem.textContent.trim() === "") {
    const msg =
      "The document is missing a title, so using a default title. " +
      "To fix this, please give your document a `<title>`. " +
      "If you need special markup in the document's title, " +
      'please use a `<h1 id="title">`.';
    const title = "Document is missing a title";
    showError(msg, name, { title, elements: [h1Elem] });
  }

  // Decorate the spec title
  const clashing = [...document.querySelectorAll('[id="title"]')].filter(
    elem => elem !== h1Elem
  );
  // An authored h1#title would keep its id in addId(), so drop it first.
  if (clashing.length) h1Elem.removeAttribute("id");
  addId(h1Elem, "", clashing.length ? "document-title" : "title");
  if (clashing.length) {
    const msg =
      "Another element already uses the id `title`, which ReSpec uses for the document title. " +
      "Give one of the two elements a different id.";
    showWarning(msg, name, { elements: clashing });
  }
  h1Elem.classList.add("title");

  setDocumentTitle(conf, h1Elem);

  // This will get relocated by a template later.
  document.body.prepend(h1Elem);
}

function setDocumentTitle(conf, h1Elem) {
  // If the h1 is newly created, it won't be connected. In this case
  // we use the <title> or a localized fallback.
  if (!h1Elem.isConnected) {
    h1Elem.textContent = document.title || `${l10n.default_title}`;
  }
  // We replace ":<br>" with ":", and "<br>" with "-", as appropriate.
  const tempElem = document.createElement("h1");
  tempElem.innerHTML = h1Elem.innerHTML
    .replace(/:<br>/g, ": ")
    .replace(/<br>/g, " - ");
  let documentTitle = norm(tempElem.textContent);

  if (conf.isPreview && conf.prNumber) {
    const prUrl = conf.prUrl || `${conf.github.repoURL}pull/${conf.prNumber}`;
    const { childNodes } = html`
      Preview of PR <a href="${prUrl}">#${conf.prNumber}</a>:
    `;
    h1Elem.prepend(...childNodes);
    documentTitle = `Preview of PR #${conf.prNumber}: ${documentTitle}`;
  }

  document.title = documentTitle;

  // conf.title is deperecated - we are keeping this here just to
  // retain backwards compat as we think the ePub generator
  // relies on it.
  conf.title = documentTitle;
}
