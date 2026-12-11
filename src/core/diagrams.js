// @ts-check
/**
 * Module core/diagrams
 *
 * Draws each `<pre class="mermaid">` as a card: the diagram on the front and
 * its source on the back. The Pele renderer loads on demand, so a document
 * with no diagrams pays nothing for it.
 */
import { getIntlData, showError, showWarning } from "./utils.js";
import { createCopyButton } from "./clipboard.js";
import css from "../styles/diagrams.css.js";
import { fetchBase } from "./text-loader.js";
import { html } from "./import-maps.js";
import { insertStyle } from "./insert-style.js";
import { sub } from "./pubsubhub.js";

export const name = "core/diagrams";

const l10n = getIntlData({
  en: {
    show_source: "Show diagram source",
    copy_aria: "Copy diagram source",
  },
  cs: {
    show_source: "Zobrazit zdroj diagramu",
    copy_aria: "Kopírovat zdroj diagramu",
  },
  de: {
    show_source: "Diagrammquelle anzeigen",
    copy_aria: "Diagrammquelle kopieren",
  },
  es: {
    show_source: "Mostrar el código del diagrama",
    copy_aria: "Copiar el código del diagrama",
  },
  fr: {
    show_source: "Afficher la source du diagramme",
    copy_aria: "Copier la source du diagramme",
  },
  ja: {
    show_source: "図のソースを表示",
    copy_aria: "図のソースをコピー",
  },
  ko: {
    show_source: "다이어그램 소스 보기",
    copy_aria: "다이어그램 소스 복사",
  },
  nl: {
    show_source: "Diagrambron tonen",
    copy_aria: "Diagrambron kopiëren",
  },
  zh: {
    show_source: "显示图表源代码",
    copy_aria: "复制图表源代码",
  },
});

const PHONE_LAYOUT_WIDTH = 320;
const LOAD_TIMEOUT_MS = 6000;
// Loading the renderer and the fonts share this budget. It stays under the
// runner's 15 second limit, after which the page is considered ready.
const DEADLINE_MS = 12000;
// The elements whose text is the diagram source: the drawn card's <code>, and
// the error card's source lines (without the message row).
const SOURCE_SELECTOR = ".diagram-source, .dg-code:not(.dg-code--hint)";

let diagramCount = 0;

/** @param {Conf} conf */
export async function run(conf) {
  if (conf.diagrams === false) return;
  const startedAt = performance.now();
  const blocks = /** @type {HTMLElement[]} */ ([
    ...document.querySelectorAll("pre.mermaid"),
  ]);
  if (!blocks.length) return;

  const outsideFigure = blocks.filter(pre => !pre.closest("figure"));
  if (outsideFigure.length) {
    showWarning("Diagrams should be inside a `<figure>`.", name, {
      hint: "Wrap the `<pre>` in a `<figure>` and add a `<figcaption>`, so the diagram is numbered and listed with the other figures.",
      elements: outsideFigure,
    });
  }

  const drawable = blocks.filter(pre => getDiagramSource(pre));
  if (!drawable.length) return;

  insertStyle(css, {
    before: document.querySelector("head link, head > *:last-child"),
  });
  if (!(await loadPele())) {
    showWarning("Could not load the diagram renderer.", name, {
      hint: "Serve `respec-pele.js` next to the ReSpec script. The diagrams stay as text until then.",
      elements: drawable,
    });
    return;
  }
  // Pele measures labels, so the fonts must be ready before it draws.
  const msLeft = Math.max(0, DEADLINE_MS - (performance.now() - startedAt));
  const fontsReady = await Promise.race([
    document.fonts ? document.fonts.ready.then(() => true) : true,
    new Promise(resolve => setTimeout(() => resolve(false), msLeft)),
  ]);
  if (!fontsReady) {
    showWarning(
      "Could not draw the diagrams: the fonts were still loading.",
      name,
      {
        hint: "The diagrams stay as text. Check that the page's fonts load.",
        elements: drawable,
      }
    );
    return;
  }
  const fontFamily = getComputedStyle(document.body).fontFamily;
  const switchRules = [];
  for (const pre of drawable) {
    try {
      switchRules.push(drawDiagram(pre, fontFamily));
    } catch (error) {
      // Not a mistake in the diagram: report it on this diagram and go on.
      console.error(error);
      showError("Could not draw a diagram.", name, {
        hint: "This is a bug in ReSpec or the renderer, not in the diagram. The diagram stays as text.",
        elements: [pre],
        cause: /** @type {Error} */ (error),
      });
    }
  }
  const swapCss = switchRules.filter(Boolean).join("\n");
  if (swapCss) {
    insertStyle(swapCss, {
      before: document.querySelector("head link, head > *:last-child"),
    });
  }

  sub("beforesave", resetCards);
  if (!document.getElementById("respec-diagrams-runtime")) {
    const script = document.createElement("script");
    script.id = "respec-diagrams-runtime";
    script.textContent = await loadRuntime();
    document.body.append(script);
  }
}

/** @param {HTMLElement} pre */
function getDiagramSource(pre) {
  return pre.textContent?.trim() ?? "";
}

/** @returns {Promise<boolean>} true if `self.pele` is ready to use */
async function loadPele() {
  if (self.pele) return true;
  // In the bundle, import.meta.url is the ReSpec script. In source mode it is
  // this file, where no chunk exists: the built one lives under builds/.
  const sourceMode = import.meta.url.endsWith("/src/core/diagrams.js");
  const localUrl = new URL(
    sourceMode ? "../../builds/respec-pele.js" : "respec-pele.js",
    import.meta.url
  ).href;
  for (const url of [localUrl, "https://www.w3.org/Tools/respec/respec-pele"]) {
    try {
      await loadScript(url);
      if (self.pele) return true;
    } catch (error) {
      console.warn(`Could not load the diagram renderer from ${url}.`, error);
    }
  }
  return false;
}

/**
 * Keep this a fetch. A `<script src>` still runs after the timeout and after
 * `script.remove()`, so a slow file would define `pele` after ReSpec gave up.
 * @param {string} url
 */
async function loadScript(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(LOAD_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Could not load ${url}`);
  const script = document.createElement("script");
  script.textContent = await response.text();
  document.head.append(script);
  script.remove();
}

/**
 * Draw one diagram, or an error card in its place.
 * @param {HTMLElement} pre
 * @param {string} fontFamily the font Pele measures the labels in
 * @returns {string} the rule that swaps its wide and phone layouts, or ""
 */
function drawDiagram(pre, fontFamily) {
  const source = getDiagramSource(pre);
  const caption = pre.closest("figure")?.querySelector("figcaption") ?? null;
  const prefix = freshPrefix();
  if (caption && !caption.id) caption.id = `${prefix}-caption`;
  const pele = /** @type {NonNullable<typeof self.pele>} */ (self.pele);

  /** @type {HTMLElement} */
  let card;
  /** @type {{ message: string, hint: string } | undefined} */
  let failure;
  let switchRule = "";
  try {
    const desktop = pele.render(source, { fontFamily, idPrefix: prefix });
    const svgs = [svgElement(desktop.svg, "desktop")];
    if (desktop.width > PHONE_LAYOUT_WIDTH) {
      const phone = pele.render(source, {
        fontFamily,
        idPrefix: `${prefix}-phone`,
        maxWidth: PHONE_LAYOUT_WIDTH,
      });
      if (phone.width < desktop.width) {
        svgs.push(svgElement(phone.svg, "mobile"));
        svgs.forEach(svg => svg.classList.add(prefix));
        const front = `.diagram-face--front .${prefix}`;
        // Pele draws labels at 14 to 16px, so three quarters keeps them at 10px
        // or more.
        switchRule = `@container (max-width: ${Math.floor(desktop.width * 0.75)}px) {
  ${front}.diagram-svg--desktop { display: none; }
  ${front}.diagram-svg--mobile { display: block; }
}`;
      }
    }
    card = buildDiagramBlock(source, svgs, caption?.id);
  } catch (error) {
    // Only the renderer's own diagram errors become an error card.
    const { PeleError } = pele;
    if (typeof PeleError !== "function" || !(error instanceof PeleError)) {
      throw error;
    }
    const { line, code, description, message } = describeError(error);
    const shownLine = Math.max(0, Math.min(line, source.split("\n").length));
    card = buildErrorBlock(
      source,
      { line: shownLine, description },
      caption?.id
    );
    failure = {
      message: `Could not draw the diagram: ${description}`,
      hint: hintFor({ line: shownLine, code }),
    };
    console.warn(message);
  }
  // The card's own attributes win over the pre's, class included. The pre's
  // classes join the card's below, except "mermaid", which marks a source.
  for (const { name, value } of pre.attributes) {
    if (card.hasAttribute(name)) continue;
    card.setAttribute(name, value);
  }
  for (const className of pre.classList) {
    if (className !== "mermaid") card.classList.add(className);
  }
  // Without a caption or an author's label, the card is named by its toolbar
  // label, so the group has an accessible name.
  const label = card.querySelector(".diagram-label");
  if (label && !card.hasAttribute("aria-labelledby")) {
    label.id = `${prefix}-label`;
    card.setAttribute("aria-labelledby", label.id);
  }
  pre.replaceWith(card);
  if (failure)
    showError(failure.message, name, { ...failure, elements: [card] });
  return switchRule;
}

/**
 * An id prefix that no element in the document uses yet, so the ids Pele
 * writes never collide with an author's.
 */
function freshPrefix() {
  let prefix;
  do {
    prefix = `respec-diagram-${diagramCount++}`;
  } while (document.querySelector(`[id^="${prefix}"]`));
  return prefix;
}

/**
 * Parse the renderer's SVG as XML, which is stricter than setting innerHTML.
 * @param {string} svg
 * @param {"desktop" | "mobile"} variant
 */
function svgElement(svg, variant) {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  const element = document.importNode(parsed.documentElement, true);
  if (!(element instanceof SVGSVGElement)) {
    throw new Error("The renderer did not return valid SVG.");
  }
  removeActiveContent(element);
  // Mark every anchor: core/link-to-dfn treats an anchor with no href as a
  // definition link, and both Pele and the sanitizer can leave one without.
  for (const anchor of element.querySelectorAll("a")) {
    anchor.setAttribute("data-no-link-to-dfn", "");
  }
  element.classList.add("diagram-svg", `diagram-svg--${variant}`);
  return element;
}

/**
 * Keep only static SVG drawing in the renderer's output, so a renderer bug
 * cannot put script, frames, animation or page-wide styles into every
 * reader's copy of the document.
 * @param {SVGSVGElement} svg
 */
function removeActiveContent(svg) {
  for (const element of svg.querySelectorAll("*")) {
    const isOutsideSvg = element.namespaceURI !== "http://www.w3.org/2000/svg";
    if (
      isOutsideSvg ||
      /^(script|foreignObject|style|animate|animateTransform|animateMotion|mpath|set|discard)$/.test(
        element.localName
      )
    ) {
      element.remove();
    }
  }
  for (const element of [svg, ...svg.querySelectorAll("*")]) {
    for (const { name, localName, value } of [...element.attributes]) {
      // A URL parser drops tabs, newlines and leading control characters, so
      // "java<tab>script:" still runs.
      const url = [...value]
        .filter(character => character.charCodeAt(0) > 32)
        .join("");
      const isScriptUrl =
        localName.toLowerCase() === "href" && /^(javascript|data):/i.test(url);
      if (/^on/i.test(localName) || isScriptUrl) element.removeAttribute(name);
    }
  }
}

/**
 * @param {string} source
 * @param {SVGSVGElement[]} svgs
 * @param {string} [captionId]
 */
function buildDiagramBlock(source, svgs, captionId) {
  const copyButton = createCopyButton(
    ".diagramHeader",
    l10n.copy_aria,
    SOURCE_SELECTOR,
    ".diagram-container"
  );
  const card = html`<div class="diagram-container" role="group">
    <header class="diagramHeader">
      <span class="diagram-label">Mermaid</span>
      <div class="diagram-toolbar">
        <button
          type="button"
          class="diagram-flip-btn"
          aria-expanded="false"
          aria-label="${l10n.show_source}"
        >
          ${"</>"}
        </button>
        ${copyButton}
      </div>
    </header>
    <div class="diagram-flip">
      <div class="diagram-face diagram-face--front">${svgs}</div>
      <div class="diagram-face diagram-face--back">
        <pre
          class="nohighlight"
          tabindex="0"
        ><code class="diagram-source">${source}</code></pre>
      </div>
    </div>
  </div>`;
  if (captionId) card.setAttribute("aria-labelledby", captionId);
  /** @type {HTMLElement} */ (card.querySelector(".diagram-face--back")).inert =
    true;
  return card;
}

/**
 * The reason a diagram failed, as the card and the ReSpec pill show it.
 * @param {unknown} error
 */
function describeError(error) {
  const { message, line, snippet, code } =
    /** @type {Error & { line?: number, snippet?: string, code?: string }} */ (
      error
    );
  const snippetLines = new Set((snippet ?? "").split("\n"));
  const description = message
    .split("\n")
    .filter(text => text && !snippetLines.has(text))
    .join(" ");
  return {
    line: line || 0,
    code,
    description: description || message,
    message,
  };
}

/**
 * @param {string} source
 * @param {{ line: number, description: string }} reason
 * @param {string} [captionId]
 */
function buildErrorBlock(source, { line, description }, captionId) {
  const numberedSource = buildNumberedSource(source, line);
  const copyButton = createCopyButton(
    ".diagramHeader",
    l10n.copy_aria,
    SOURCE_SELECTOR,
    ".diagram-container"
  );
  const card = html`<div
    class="diagram-container diagram-container--error"
    role="group"
  >
    <header class="diagramHeader">
      <span class="diagram-label diagram-label--error">Mermaid</span>
      <span class="diagram-error-message">Error: ${description}</span>
      ${copyButton}
    </header>
    <div class="diagram-error-source">
      <pre class="nohighlight" tabindex="0">${numberedSource}</pre>
    </div>
  </div>`;
  if (captionId) card.setAttribute("aria-labelledby", captionId);
  return card;
}

/**
 * The source with line numbers and the failing line marked.
 * @param {string} source
 * @param {number} failingLine
 */
function buildNumberedSource(source, failingLine) {
  const code = document.createElement("code");
  code.className = "diagram-source-grid nohighlight";
  source.split("\n").forEach((text, index) => {
    const lineNumber = index + 1;
    const isError = lineNumber === failingLine;

    const indicator = document.createElement("span");
    indicator.className = isError
      ? "dg-indicator dg-indicator--error"
      : "dg-indicator";
    if (isError) {
      indicator.textContent = "⚠️";
      indicator.setAttribute("aria-hidden", "true");
    }

    const gutter = document.createElement("span");
    gutter.className = isError ? "dg-gutter dg-gutter--error" : "dg-gutter";
    gutter.textContent = String(lineNumber);

    const content = document.createElement("span");
    content.className = isError ? "dg-code dg-code--error" : "dg-code";
    content.textContent = text;

    code.append(indicator, gutter, content);
  });
  return code;
}

/**
 * What the author should do about a failed diagram.
 * @param {{ line: number, code?: string }} reason
 */
function hintFor({ line, code }) {
  if (line) return `The card shows the source with line ${line} marked.`;
  if (code === "unsupported-diagram") {
    return "Start the diagram with a type such as `flowchart`, `sequenceDiagram` or `classDiagram`.";
  }
  return "The card shows the diagram source.";
}

/**
 * Put the cards back as they were before any flip, so a document saved just
 * after a click does not keep the flipped state.
 * @param {HTMLElement} documentElement the clone being saved
 */
function resetCards(documentElement) {
  documentElement.querySelectorAll(".diagram-container").forEach(card => {
    card.classList.remove(
      "diagram-container--active",
      "diagram-container--flipped"
    );
    card
      .querySelector(".diagram-flip-btn")
      ?.setAttribute("aria-expanded", "false");
    card.querySelector(".diagram-face--front")?.removeAttribute("inert");
    card.querySelector(".diagram-face--back")?.setAttribute("inert", "");
    const flip = card.querySelector(".diagram-flip");
    if (flip instanceof HTMLElement) {
      flip.style.minHeight = "";
      if (!flip.getAttribute("style")) flip.removeAttribute("style");
    }
  });
}

/** @returns {Promise<string>} the script that runs the cards in a saved page */
async function loadRuntime() {
  try {
    return (await import("text!./diagrams.runtime.js")).default;
  } catch {
    return fetchBase("./src/core/diagrams.runtime.js");
  }
}
