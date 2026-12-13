// @ts-check
// Module core/id-headers
// All headings are expected to have an ID, unless their immediate container has one.
// This is currently in core though it comes from a W3C rule. It may move in the future.

export const name = "core/id-headers";
import { addId, getIntlData, norm } from "./utils.js";
import { html } from "./import-maps.js";

const localizationStrings = {
  en: {
    /**
     *
     * @param {"Appendix" | "Section"} sectionType
     * @param {HTMLElement | null} sectionNumber
     */
    permalinkLabel(sectionType, sectionNumber) {
      let label = `Permalink for${
        !sectionNumber ? " this" : ""
      } ${sectionType}`;
      if (sectionNumber) {
        label += ` ${norm(sectionNumber.textContent)}`;
      }
      return label;
    },
  },
};
const l10n = getIntlData(localizationStrings);

/**
 * @param {Conf} conf
 */
export function run(conf) {
  /** @type {NodeListOf<HTMLElement>} */
  const headings = document.querySelectorAll(
    `section:not(.head,#abstract,#sotd) h2, h3, h4, h5, h6`
  );
  for (const h of headings) {
    // prefer for ID: heading.id > parentElement.id > newly generated heading.id
    let id = h.id;
    if (!id) {
      addId(h);
      id = h.parentElement?.id || h.id;
    } else if (id === h.parentElement?.id) {
      // core/structure gave the section this custom id: keep it there only.
      h.removeAttribute("id");
    } else if (
      h.parentElement?.localName === "section" &&
      h.parentElement.firstElementChild === h &&
      !h.parentElement.id
    ) {
      // core/structure skips noTOC documents and .notoc sections, so it never
      // gave this section the id; do it here so the id does not depend on them.
      h.parentElement.id = id;
      h.removeAttribute("id");
    }
    if (!conf.addSectionLinks) continue;
    const label = l10n.permalinkLabel(
      h.closest(".appendix") ? "Appendix" : "Section",
      h.querySelector(":scope > bdi.secno")
    );
    const wrapper = html`<div class="header-wrapper"></div>`;
    h.replaceWith(wrapper);
    const selfLink = html`<a
      href="#${id}"
      class="self-link"
      aria-label="${label}"
    ></a>`;
    wrapper.append(h, selfLink);
  }
}
