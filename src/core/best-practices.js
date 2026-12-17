// @ts-check
// Module core/best-practices
// Handles the marking up of best practices, and can generate a summary of all of them.
// A summary is generated for each section with ID bp-summary or class bp-summary.
// Each label (data-label) is numbered separately; data-for limits a summary to one label.
// Best practices are marked up with span.practicelab.
import { addId, getIntlData, makeSafeCopy, showWarning } from "./utils.js";
import { lang as defaultLang } from "../core/l10n.js";
import { html } from "./import-maps.js";

export const name = "core/best-practices";

const localizationStrings = {
  en: {
    best_practice: "Best Practice",
    best_practice_summary: "Best Practices Summary",
  },
  ja: {
    best_practice: "最良実施例",
  },
  de: {
    best_practice: "Musterbeispiel",
  },
  zh: {
    best_practice: "最佳实践",
  },
  fr: {
    best_practice: "Bonne pratique",
    best_practice_summary: "Résumé des bonnes pratiques",
  },
};
const l10n = getIntlData(localizationStrings);
// Mark the label with the language of the translation getIntlData picked, so
// "fr-FR" gets "fr" and not "en", or screen readers read French text as English.
const regionless = defaultLang.toLowerCase().match(/^(\w{2,3})-/)?.[1];
const lang =
  [defaultLang.toLowerCase(), regionless].find(
    tag => tag && tag in localizationStrings
  ) ?? "en";

export function run() {
  /** @type {NodeListOf<HTMLElement>} */
  const bps = document.querySelectorAll(".practicelab");
  // A summary lists every practice, or only those whose label equals its data-for.
  /** @type {NodeListOf<HTMLElement>} */
  const summaries = document.querySelectorAll("#bp-summary, .bp-summary");
  const lists = new Map(
    [...summaries].map(summary => [summary, document.createElement("ul")])
  );
  const counts = new Map();
  const found = new Set();
  [...bps].forEach(bp => {
    const id = addId(bp, "bp");
    const customLabel = bp.dataset.label?.trim();
    const label = customLabel || l10n.best_practice;
    // Number each label on its own, so mixed kinds do not interleave.
    const num = (counts.get(label) ?? 0) + 1;
    counts.set(label, num);
    const bdi = html`<bdi>${label} ${num}</bdi>`;
    if (!customLabel) bdi.lang = lang;
    const localizedBpName = html`<a class="marker self-link" href="${`#${id}`}"
      >${bdi}</a
    >`;

    for (const [summary, list] of lists) {
      const kind = summary.dataset.for?.trim();
      if (kind && kind !== label.trim()) continue;
      found.add(summary);
      const marker = localizedBpName.cloneNode(true);
      list.appendChild(html`<li>${marker}: ${makeSafeCopy(bp)}</li>`);
    }

    const container = bp.closest("div");
    if (!container) {
      // This is just an inline best practice...
      bp.classList.add("advisement");
      return;
    }

    // Make the advisement box
    container.classList.add("advisement");
    const title = html`${localizedBpName.cloneNode(true)}: ${bp}`;
    container.prepend(...title.childNodes);
  });
  for (const [summary, list] of lists) {
    if (found.has(summary)) {
      const existingHeading = summary.querySelector(
        ":scope > :is(h1, h2, h3, h4, h5, h6)"
      );
      if (!existingHeading) {
        const summaryLabel =
          summary.dataset.label?.trim() || l10n.best_practice_summary;
        summary.prepend(html`<h1>${summaryLabel}</h1>`);
      }
      summary.append(list);
      continue;
    }
    const msg = bps.length
      ? `Best practices summary (#${summary.id || "bp-summary"}) matches no best practice (data-for="${summary.dataset.for}").`
      : `Using best practices summary (#bp-summary) but no best practices found.`;
    showWarning(msg, name);
    summary.remove();
  }
}
