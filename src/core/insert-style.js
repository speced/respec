// @ts-check
// Module core/insert-style
// One place where ReSpec adds its own `<style>` elements to the head.
//
// `disableDarkStyles()` only rewrites what this module inserted, so a stylesheet created
// directly with `createElement` will not be reached, and a spec author's own `<style>` is out
// of reach for the same reason.

export const name = "core/insert-style";

/** The stylesheets `disableDarkStyles()` rewrites. */
const inserted = new Set();

let darkStylesDisabled = false;

/**
 * Removes every `@media` block that requests a dark color scheme.
 *
 * CSS with nothing to remove comes back untouched. Anything else comes back through the
 * browser's CSS parser, so formatting is normalized, comments are gone, and whatever the
 * parser rejects is dropped rather than passed along.
 *
 * `not (prefers-color-scheme: dark)` is kept: it forces a page light, so removing it would do
 * the opposite of what the caller asked for.
 *
 * @param {string} css
 * @returns {string}
 */
function stripDarkMediaBlocks(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const kept = [];
  let removed = false;
  for (const rule of sheet.cssRules) {
    const isDarkMedia =
      rule instanceof CSSMediaRule &&
      /prefers-color-scheme\s*:\s*dark/i.test(rule.conditionText) &&
      !/\bnot\b/i.test(rule.conditionText);
    if (isDarkMedia) removed = true;
    else kept.push(rule.cssText);
  }
  return removed ? kept.join("\n") : css;
}

/**
 * The first stylesheet in the head that the spec author wrote: a `<style>` or a
 * `<link rel=stylesheet>` that is a direct child of the head, is not one of ReSpec's own
 * (`inserted`), and is not a W3C-owned sheet. The W3C sheets are skipped by URL, because an
 * author can also put `class="removeOnSave"` on their own element.
 * Local mirrors of the W3C sheets are not recognized.
 *
 * @returns {Element|null}
 */
function firstAuthorSheet() {
  const candidates = document.head.querySelectorAll(
    ":scope > style, :scope > link[rel~='stylesheet']:not([href*='www.w3.org/StyleSheets/'])"
  );
  return [...candidates].find(el => !inserted.has(el)) ?? null;
}

/**
 * Both nodes must be in the same tree: for a detached node the DOM still reports
 * a direction, which says nothing about document order.
 *
 * @param {Node} node
 * @param {Node} other
 * @returns {boolean} whether `node` comes before `other` in document order
 */
function precedes(node, other) {
  return !!(
    node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING
  );
}

/**
 * Add one of ReSpec's stylesheets to the head, ahead of the author's stylesheets so that an
 * author rule of equal specificity wins. With no author stylesheet it is appended.
 *
 * @param {string} css
 * @param {object} [options]
 * @param {string} [options.id] when something needs to find the element again
 * @param {string} [options.className]
 * @param {Element|null} [options.before] insert ahead of this node, unless an author
 * stylesheet comes first; null or omitted means "ahead of the first author stylesheet"
 * @returns {HTMLStyleElement} the inserted element
 */
export function insertStyle(css, { id, className, before } = {}) {
  const style = document.createElement("style");
  if (id) style.id = id;
  // Explicit undefined check: `style.className = undefined` would serialize as
  // `class="undefined"`, and callers pass "" to mean "no classes".
  if (className !== undefined) style.className = className;
  style.textContent = darkStylesDisabled ? stripDarkMediaBlocks(css) : css;
  const author = firstAuthorSheet();
  let anchor = before ?? author;
  // Only compare positions for a child of the head: a node elsewhere gets `insertBefore`'s
  // own error, and `compareDocumentPosition` would report DISCONNECTED for a detached one.
  if (
    before?.parentNode === document.head &&
    author &&
    precedes(author, before)
  ) {
    anchor = author;
  }
  // Insert through `head` rather than `anchor.before(style)`, which would let the anchor
  // choose the parent and put ReSpec's CSS in the body for an anchor that lives there.
  document.head.insertBefore(style, anchor);
  inserted.add(style);
  return style;
}

/**
 * Removes ReSpec's dark rules from the stylesheets it has already added, and from any added
 * afterwards. Call it when an editor has set `darkMode: false`.
 *
 * It only reaches stylesheets that went through `insertStyle`, so a spec author's own
 * `<style>` is never rewritten, and neither is anything ReSpec created directly with
 * `createElement`.
 *
 * Existing ones have to be revisited because profile modules are imported with `Promise.all`,
 * so several insert their stylesheets before any config is read.
 *
 * The flag lives for the life of the realm. Every path today builds one document per realm, so
 * a second spec in the same realm would inherit it.
 */
export function disableDarkStyles() {
  darkStylesDisabled = true;
  inserted.forEach(style => {
    const stripped = stripDarkMediaBlocks(style.textContent);
    if (stripped !== style.textContent) style.textContent = stripped;
  });
}
