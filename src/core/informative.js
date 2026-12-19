// @ts-check
// Module core/informative
// Mark specific sections as informative, based on CSS
import { getIntlData } from "../core/utils.js";
import { html } from "./import-maps.js";

export const name = "core/informative";

const localizationStrings = {
  en: {
    informative: "This section is non-normative.",
  },
  nl: {
    informative: "Dit onderdeel is niet-normatief.",
  },
  ko: {
    informative: "이 부분은 비규범적입니다.",
  },
  ja: {
    informative: "この節は仕様には含まれません．",
  },
  de: {
    informative: "Dieser Abschnitt ist nicht normativ.",
  },
  zh: {
    informative: "本章节不包含规范性内容。",
  },
  cs: {
    informative: "Tato sekce není normativní.",
  },
  fr: {
    informative: "Cette section est non normative.",
  },
  pt: {
    informative: "Esta seção não é normativa.",
  },
};

const l10n = getIntlData(localizationStrings);

export function run() {
  Array.from(document.querySelectorAll("section.informative"))
    .map(informative => informative.querySelector("h2, h3, h4, h5, h6"))
    .filter(
      /** @type {(h: Element | null) => h is HTMLHeadingElement} */ (
        heading => heading !== null
      )
    )
    .forEach(heading => {
      heading.after(html`<p><em>${l10n.informative}</em></p>`);
    });
}
