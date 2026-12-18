// @ts-check
/**
 * Module core/markdown
 * Handles the optional markdown processing.
 *
 * Markdown support is optional. It is enabled by setting the `format`
 * property of the configuration object to "markdown."
 *
 * We use marked for parsing Markdown:
 * https://github.com/markedjs/marked
 *
 */

import { getElementIndentation, xmlEscape } from "./utils.js";
import { marked } from "./import-maps.js";
import { sub } from "./pubsubhub.js";

export const name = "core/markdown";

// Profiles without core/diagrams (AOM, DiNI) never set conf.diagrams, so a mermaid
// fence there stays a plain code block. Read it when a fence renders, because
// core/data-include renders markdown before this module's run().
/** @type {Conf | undefined} */
let runConf;
// True while markdownToHtml parses text that never went through innerHTML.
let parsingRawText = false;
// True when that text goes into a [data-format=markdown] section, which this
// module converts again after the include is in the page.
let inMarkdownSection = false;
sub("start-all", (/** @type {Conf} */ conf) => (runConf = conf), {
  once: true,
});

const gtEntity = /&gt;/gm;
const ampEntity = /&amp;/gm;

// Marks code rendered from an include on a markdown page, so convertElement can
// keep its entity text literal when its later markdownToHtml pass decodes it.
const tagRawCode = (/** @type {string} */ html) =>
  parsingRawText && (runConf?.format === "markdown" || inMarkdownSection)
    ? html.replace("<code", "<code data-raw-code")
    : html;

class Renderer extends marked.Renderer {
  /**
   * @param {import('marked').Tokens.Code} token
   * @returns {string}
   */
  // @ts-expect-error - our token signature is compatible at runtime; marked's d.ts is minified
  code(token) {
    const { text: code, lang: infoString = "" } = token;
    const { language, ...metaData } = Renderer.parseInfoString(infoString);

    // regex to check whether the language is webidl
    if (/(^webidl$)/i.test(language)) {
      return `<pre class="idl">${code}</pre>`;
    }

    // A mermaid fence is a figure, so core/figures numbers and lists it. An
    // optional "title" in the info string becomes the figcaption. The text is
    // HTML-escaped when the Markdown comes from the document's innerHTML (only
    // & < > are) and raw when it comes from an include. Undo the escapes for
    // the first kind only, so literal entity text in an include survives.
    if (runConf?.diagrams && /^mermaid$/i.test(language)) {
      const escapeOnce = (/** @type {string} */ text) =>
        xmlEscape(
          parsingRawText
            ? text
            : text
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&amp;/g, "&")
        );
      const caption = metaData.title
        ? `<figcaption>${escapeOnce(metaData.title)}</figcaption>`
        : "";
      return `<figure><pre class="mermaid">${escapeOnce(code)}</pre>${caption}</figure>`;
    }
    const html = tagRawCode(
      super
        .code(/** @type {any} */ ({ ...token, lang: language }))
        .replace(`class="language-`, `class="`)
    );

    const { example, illegalExample } = metaData;
    if (!example && !illegalExample) return html;

    const title = example || illegalExample;
    const className = `${language} ${example ? "example" : "illegal-example"}`;
    return html.replace("<pre>", `<pre title="${title}" class="${className}">`);
  }

  /**
   * @param {import('marked').Tokens.Codespan} token
   */
  codespan(token) {
    return tagRawCode(super.codespan(token));
  }

  /**
   * @param {import('marked').Tokens.Image} token
   */
  image(token) {
    const { href, title, text } = token;
    if (!title) {
      return super.image(token);
    }
    const html = String.raw;
    return html`
      <figure>
        <img src="${href}" alt="${text}" />
        <figcaption>${title}</figcaption>
      </figure>
    `;
  }

  /**
   * @param {string} infoString
   */
  static parseInfoString(infoString) {
    const firstSpace = infoString.search(/\s/);
    if (firstSpace === -1) {
      return { language: infoString };
    }

    const language = infoString.slice(0, firstSpace);
    const metaDataStr = infoString.slice(firstSpace + 1);
    let metaData;
    if (metaDataStr) {
      try {
        metaData = JSON.parse(`{ ${metaDataStr} }`);
      } catch (error) {
        console.error(error);
      }
    }

    return { language, ...metaData };
  }

  /**
   * @param {import('marked').Tokens.Heading} token
   */
  heading(token) {
    const text = this.parser.parseInline(token.tokens);
    const level = token.depth;
    const headingWithIdRegex = /(.+)\s+{#([\w-]+)}$/;
    const match = text.match(headingWithIdRegex);
    if (match) {
      const [, textContent, id] = match;
      return `<h${level} id="${id}">${textContent}</h${level}>`;
    }
    return super.heading(token);
  }
}

/** @type {import('marked').MarkedOptions} */
const config = {
  gfm: true,
  renderer: /** @type {any} */ (new Renderer()),
};

/**
 * Normalize indentation by stripping the leading whitespace determined from
 * the first non-empty line. This handles mixed-indentation HTML content where
 * some lines (e.g., from rendered markdown inside sections) may have less
 * indentation than the outer HTML structure. marked v16 is stricter: HTML
 * indented 4+ spaces is treated as a code block, so we must strip outer
 * indentation even when inner content has lines at column 0.
 * @param {string} text
 */
function normalizeIndent(text) {
  if (!text) return text;
  const lines = text.trimEnd().split("\n");
  const firstNonEmpty = lines.findIndex(l => l.trim());
  if (firstNonEmpty === -1) return "";
  const nonEmptyLines = lines.slice(firstNonEmpty);
  const firstIndent = nonEmptyLines[0].search(/[^\s]/);
  if (firstIndent < 1) return nonEmptyLines.join("\n");
  const prefix = " ".repeat(firstIndent);
  return nonEmptyLines
    .map(s => (s.startsWith(prefix) ? s.slice(firstIndent) : s))
    .join("\n");
}

/**
 * @param {string} text
 * @param {object} options
 * @param {boolean} options.inline
 * @param {boolean} [options.raw] the text is a file's contents, not innerHTML
 * @param {boolean} [options.inMarkdownSection] the result goes into a [data-format=markdown] section
 */
export function markdownToHtml(text, options = { inline: false }) {
  const normalizedLeftPad = normalizeIndent(text);
  // As markdown is pulled from HTML, > and & are already escaped and
  // so blockquotes aren't picked up by the parser. This fixes it.
  const potentialMarkdown = options.raw
    ? normalizedLeftPad
    : normalizedLeftPad.replace(gtEntity, ">").replace(ampEntity, "&");

  parsingRawText = !!options.raw;
  inMarkdownSection = !!options.inMarkdownSection;
  try {
    return options.inline
      ? marked.parseInline(potentialMarkdown, config)
      : marked.parse(potentialMarkdown, config);
  } finally {
    parsingRawText = false;
    inMarkdownSection = false;
  }
}

/**
 * @param {string} selector
 * @return {(el: Element) => Element[]}
 */
function convertElements(selector) {
  return element => {
    const elements = element.querySelectorAll(selector);
    elements.forEach(convertElement);
    return Array.from(elements);
  };
}

/**
 * @param {Element} element
 */
function convertElement(element) {
  for (const pre of element.getElementsByTagName("pre")) {
    // HTML parser implicitly removes a newline after <pre>
    // which breaks reindentation algorithm
    pre.prepend("\n");
  }
  // markdownToHtml decodes entities in innerHTML, which would turn the literal
  // text `&lt;` in a diagram into `<`. Take diagram text out and put it back.
  /** @type {string[]} */
  const diagramTexts = [];
  for (const pre of element.querySelectorAll("pre.mermaid")) {
    pre.setAttribute("data-diagram-text", String(diagramTexts.length));
    diagramTexts.push(pre.textContent ?? "");
    pre.textContent = "";
  }
  // Code from an include was already rendered with its entity text intact, so
  // set it aside the same way.
  /** @type {string[]} */
  const rawCodeTexts = [];
  for (const code of element.querySelectorAll("code[data-raw-code]")) {
    code.setAttribute("data-raw-code", String(rawCodeTexts.length));
    rawCodeTexts.push(code.textContent ?? "");
    code.textContent = "";
  }
  element.innerHTML = markdownToHtml(element.innerHTML);
  for (const pre of element.querySelectorAll("pre[data-diagram-text]")) {
    const index = Number(pre.getAttribute("data-diagram-text"));
    pre.removeAttribute("data-diagram-text");
    pre.textContent = diagramTexts[index];
  }
  for (const code of element.querySelectorAll("code[data-raw-code]")) {
    const index = Number(code.getAttribute("data-raw-code"));
    code.removeAttribute("data-raw-code");
    code.textContent = rawCodeTexts[index];
  }
}

/**
 * CommonMark requires additional empty newlines between markdown and HTML lines.
 * This function adds them as a backward compatibility workaround.
 * @param {HTMLElement} element
 * @param {string} selector
 */
function workaroundBlockLevelMarkdown(element, selector) {
  /** @type {NodeListOf<HTMLElement>} */
  const elements = element.querySelectorAll(selector);
  for (const element of elements) {
    const { innerHTML } = element;
    if (/^<\w/.test(innerHTML.trimStart())) {
      // if the block content starts with HTML-like format
      // then assume it doesn't need a workaround
      continue;
    }
    // Double newlines are needed to be parsed as Markdown
    const lines = innerHTML.split("\n");
    const firstTwo = lines.slice(0, 2).join("\n");
    const lastTwo = lines.slice(-2).join("\n");
    if (firstTwo.trim()) {
      element.prepend("\n\n");
    }
    if (lastTwo.trim()) {
      // keep the indentation of the end tag
      const indentation = getElementIndentation(element);
      element.append(`\n\n${indentation}`);
    }
  }
}

/**
 * @param {Iterable<Element>} elements
 */
function substituteWithTextNodes(elements) {
  Array.from(elements).forEach(element => {
    element.replaceWith(element.textContent);
  });
}

const processMDSections = convertElements("[data-format='markdown']:not(body)");
const blockLevelElements =
  "[data-format=markdown], section, div, address, article, aside, figure, header, main";

/**
 * @param {Conf} conf
 */
export function run(conf) {
  const hasMDSections = !!document.querySelector(
    "[data-format=markdown]:not(body)"
  );
  const isMDFormat = conf.format === "markdown";
  if (!isMDFormat && !hasMDSections) {
    return; // Nothing to be done
  }
  // Only has markdown-format sections
  if (!isMDFormat) {
    processMDSections(document.body);
    return;
  }
  // We transplant the UI to do the markdown processing
  const rsUI = document.getElementById("respec-ui");
  rsUI?.remove();
  // The new body will replace the old body
  const newBody = document.body.cloneNode(true);
  // Marked expects markdown be flush against the left margin
  // so we need to normalize the inner text of some block
  // elements.
  workaroundBlockLevelMarkdown(newBody, blockLevelElements);
  convertElement(newBody);
  // Remove links where class .nolinks
  substituteWithTextNodes(newBody.querySelectorAll(".nolinks a[href]"));
  // Frankenstein the whole thing back together
  if (rsUI) newBody.append(rsUI);
  document.body.replaceWith(newBody);
}
