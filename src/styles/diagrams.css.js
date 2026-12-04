/* --- Diagrams --- */
const css = String.raw;

// prettier-ignore
export default css`
/* The colors follow the page. The W3C stylesheets set --text and --bg for
   whichever scheme is showing, and the fallbacks are the light values. */
:root {
  --pele-bg: var(--bg, #fff);
  --pele-fg: var(--text, #1f1f1f);
  --pele-line: var(--pele-fg);
  --pele-muted: color-mix(in srgb, var(--pele-fg) 62%, var(--pele-bg));
  --pele-surface: color-mix(in srgb, var(--pele-fg) 7%, var(--pele-bg));
  --pele-surface-alt: color-mix(in srgb, var(--pele-fg) 14%, var(--pele-bg));
  --pele-border: color-mix(in srgb, var(--pele-fg) 45%, var(--pele-bg));
  --pele-accent: color-mix(in srgb, #5b7bd5 75%, var(--pele-fg));
  --diagram-accent: var(--logo-bg, var(--pele-accent));
  --diagram-bg: color-mix(in srgb, var(--diagram-accent) 6%, var(--pele-bg));
  --diagram-error-border: var(--issue-border, #d73a49);
  --diagram-error-bg: var(--issue-bg, #ffeef0);
  --diagram-error-color: var(--issueheading-text, #86181d);
  --diagram-header-bg: var(--logo-bg, #005a9c);
  --diagram-header-color: var(--logo-text, #fff);
  --diagram-back-bg: color-mix(in srgb, var(--pele-fg) 2%, var(--pele-bg));
  --diagram-btn-bg: color-mix(in srgb, var(--pele-fg) 8%, var(--pele-bg));
  --diagram-btn-border: color-mix(in srgb, var(--diagram-accent) 30%, var(--pele-bg));
  --diagram-btn-color: color-mix(in srgb, var(--diagram-accent) 75%, var(--pele-fg));
  --diagram-btn-hover-bg: color-mix(in srgb, var(--pele-fg) 14%, var(--pele-bg));
  --diagram-btn-hover-color: var(--pele-fg);
  --diagram-gutter-color: var(--pele-muted);
}

.diagram-container {
  box-sizing: border-box;
  border: 1px solid color-mix(in srgb, var(--diagram-accent) 80%, var(--pele-bg));
  border-radius: 4px;
  background: var(--diagram-bg);
  position: relative;
}

.diagram-flip {
  position: relative;
  box-sizing: border-box;
  padding: 0.75em;
}

.diagram-face {
  position: absolute;
  inset: 0;
  transition: opacity 0.3s ease-in-out;
}

.diagram-face--front {
  position: relative;
  container-type: inline-size;
}

.diagram-face--front svg {
  display: block;
  max-width: 100%;
  height: auto;
}

/* A wide drawing also has a phone layout. diagrams.js writes one @container
   rule per diagram that swaps them when the card gets too narrow for the wide one. */
.diagram-face--front .diagram-svg--mobile {
  display: none;
}

.diagram-face--back {
  opacity: 0;
  pointer-events: none;
  overflow: auto;
  background: var(--diagram-back-bg);
  /* The card's rounded 1px border leaves a 3px curve inside, so round the face to match. */
  border-radius: 3px;
}

.diagram-container--flipped .diagram-face--front {
  opacity: 0;
}

.diagram-container--flipped .diagram-face--back {
  opacity: 1;
  pointer-events: auto;
}

.diagram-error-source {
  overflow: auto;
  background: var(--diagram-back-bg);
  border-end-end-radius: 3px;
}

.diagram-face--back pre,
.diagram-error-source pre {
  margin: 0;
  padding: 1em;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
}

.diagramHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75em;
  padding: 0.4em 0.6em 0.4em 0.75em;
  min-height: 2em;
  box-sizing: border-box;
}

.diagramHeader .diagram-label {
  background: var(--diagram-bg);
  border-radius: 3px;
  padding: 0.15em 0.4em;
  color: color-mix(in srgb, var(--diagram-accent) 74%, var(--pele-fg));
  font-family: sans-serif;
  font-weight: bold;
  font-size: 0.75em;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

/* On a drawn card the header floats over the drawing and takes no space, so the
   padding stays even all round. It shows with the toolbar. The error card keeps
   its header in the flow because the message must always be readable. */
.diagram-container:not(.diagram-container--error) .diagramHeader {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s, left 0.3s ease-in-out;
}

.diagram-container:not(.diagram-container--error):hover .diagramHeader,
.diagram-container:not(.diagram-container--error):focus-within .diagramHeader,
.diagram-container:not(.diagram-container--error):has([data-copy-state]) .diagramHeader,
.diagram-container--active:not(.diagram-container--error) .diagramHeader,
.diagram-container--flipped:not(.diagram-container--error) .diagramHeader {
  opacity: 1;
}

/* Leave room for the header band that floats over the top of the source. */
.diagram-face--back pre {
  padding: 4.5em 1.25em 1.25em;
}

/* The "Mermaid" label names the source, so it shows only on the source face.
   Opacity, not display, keeps it available as the accessible name of the figure. */
.diagram-container:not(.diagram-container--error) .diagram-label {
  opacity: 0;
  transition: opacity 0.3s;
}

.diagram-container--flipped:not(.diagram-container--error) .diagram-label {
  opacity: 1;
}

/* The source face reads like the error card in blue: a thick left bar, a tinted
   band across the top that holds the label and buttons, and roomier padding.
   The bar is a background stripe on a card-sized pseudo-element, so the card's
   own rounded corners clip it. It grows from 1px to 8px with the fade, and the
   header slides with it, so the layout never jumps. */
.diagram-container:not(.diagram-container--error)::before {
  content: "";
  position: absolute;
  inset: -1px;
  z-index: 2;
  pointer-events: none;
  border-radius: 4px;
  background: linear-gradient(
      color-mix(in srgb, var(--diagram-accent) 80%, var(--pele-bg)),
      color-mix(in srgb, var(--diagram-accent) 80%, var(--pele-bg))
    )
    no-repeat left / 1px 100%;
  transition: background-size 0.3s ease-in-out;
}

.diagram-container--flipped:not(.diagram-container--error)::before {
  background-size: 8px 100%;
}

.diagram-container--flipped:not(.diagram-container--error) .diagramHeader {
  inset: 0 0 auto 7px;
  background: color-mix(in srgb, var(--diagram-accent) 12%, var(--pele-bg));
  border-bottom: 1px solid color-mix(in srgb, var(--diagram-accent) 35%, transparent);
  border-top-right-radius: 3px;
}

.diagram-container--flipped:not(.diagram-container--error) .diagram-label {
  background: transparent;
  color: var(--pele-fg);
  padding: 0;
}

/* Hidden with opacity, not visibility: a visibility:hidden toolbar cannot take
   focus, so keyboard users could never reach it. pointer-events:none keeps a
   hidden toolbar from catching a tap meant to reveal it. */
.diagram-toolbar {
  display: flex;
  align-items: stretch;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s;
  border: 1px solid var(--diagram-btn-border);
  border-radius: 4px;
  background: var(--pele-bg);
  height: 1.75rem;
  box-sizing: border-box;
}

.diagram-container:hover .diagram-toolbar,
.diagram-container:focus-within .diagram-toolbar,
.diagram-container:has([data-copy-state]) .diagram-toolbar,
.diagram-container--active .diagram-toolbar,
.diagram-container--flipped .diagram-toolbar {
  opacity: 1;
  pointer-events: auto;
}

.diagram-flip-btn,
.diagramHeader .respec-button-copy-paste {
  /* Safari paints a <button> in its own light scheme unless told otherwise, which
     turns a dark fill white on a dark page. */
  color-scheme: light dark;
  background: transparent;
  border: none;
  color: var(--diagram-btn-color);
  cursor: pointer;
  padding: 0 0.5em;
  text-decoration: none !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.diagram-flip-btn {
  font-family: monospace;
  font-size: 0.8em;
  border-start-start-radius: 3px;
  border-end-start-radius: 3px;
}

.diagram-toolbar .respec-button-copy-paste {
  border-inline-start: 1px solid var(--diagram-btn-border);
  border-start-end-radius: 3px;
  border-end-end-radius: 3px;
}

.diagramHeader .respec-button-copy-paste {
  position: relative;
  inset: auto;
  width: auto;
  height: auto;
  min-width: 2.25em;
  border-radius: 0;
  /* The copy icon and the hidden check icon share one cell, so the invisible
     one leaves no blank strip beside the visible one. */
  display: inline-grid;
  place-items: center;
}

.diagram-container--error .diagramHeader .respec-button-copy-paste {
  border: 1px solid var(--diagram-btn-border);
  border-radius: 4px;
  background: var(--pele-bg);
  height: 1.75rem;
  flex-shrink: 0;
}

.diagramHeader .respec-button-copy-paste svg {
  fill: currentColor;
  grid-area: 1 / 1;
}

/* The shared narrow-page rule drops the bubble under the button, where the
   diagram would cover it, so keep the bubble beside the toolbar button. */
@media (max-width: 30em) {
  .diagramHeader .respec-button-copy-paste::after {
    inset-inline-start: 100%;
    top: 50%;
    translate: 0 -50%;
    margin: 0;
    margin-inline-start: 0.5em;
  }
}

.diagramHeader .diagram-flip-btn:focus-visible,
.diagramHeader .respec-button-copy-paste:focus-visible {
  outline: 2px solid var(--pele-fg);
  outline-offset: -3px;
}

.diagram-flip-btn:hover,
.diagramHeader .respec-button-copy-paste:hover {
  background: var(--diagram-btn-hover-bg);
  color: var(--diagram-btn-hover-color);
}

/* The shared copy-button stylesheet paints light-theme colors on these states:
   a #ccc border, a #51a7e8 focus ring, a gradient and a shadow. The doubled class beats the shared
   :focus:hover rule on specificity. Pin them to the
   diagram colors so a dark page never shows a bright divider. */
.diagramHeader .respec-button-copy-paste.respec-button-copy-paste:is(:hover, :active, :focus, .selected) {
  border-color: var(--diagram-btn-border);
  background-image: none;
  box-shadow: none;
}

.diagramHeader .respec-button-copy-paste.respec-button-copy-paste:is(:active, .selected) {
  background-color: var(--diagram-btn-hover-bg);
}

.diagram-container--error {
  border-color: var(--diagram-error-border);
  border-left-width: 8px;
  background: var(--diagram-error-bg);
}

.diagram-container--error:hover,
.diagram-container--error:focus-within {
  border-color: var(--diagram-error-border);
}

.diagram-container--error .diagramHeader {
  opacity: 1;
  pointer-events: auto;
  border-bottom: 1px solid color-mix(in srgb, var(--diagram-error-border) 35%, transparent);
}

.diagram-container--error,
.diagram-container--error * {
  text-decoration: none !important;
}

/* Same specificity as the plain .diagramHeader .diagram-label rule but declared
   later, so it wins on source order without needing !important. */
.diagramHeader .diagram-label--error {
  background: transparent;
  color: var(--pele-fg);
}

.diagram-error-message {
  color: var(--diagram-error-color);
  font-size: 0.85em;
  flex: 1;
  min-width: 0;
  margin-inline-start: 0.5em;
  text-align: start;
  overflow-wrap: anywhere;
}

.diagram-source-grid {
  display: grid;
  grid-template-columns: 1.5em 2.5em 1fr;
  padding: 0.5em 0;
  white-space: pre;
}

.dg-indicator {
  text-align: center;
  user-select: none;
  display: grid;
  place-content: center;
  border-inline-start: 3px solid transparent;
  padding-inline-start: 0.25em;
}

.dg-indicator--error {
  border-inline-start-color: var(--diagram-error-border);
  background: color-mix(in srgb, var(--diagram-error-border) 20%, var(--pele-bg));
}

.dg-gutter {
  text-align: end;
  padding-inline-end: 0.75em;
  color: var(--diagram-gutter-color);
  user-select: none;
}

.dg-gutter--error {
  color: var(--diagram-error-color);
  font-weight: bold;
  background: color-mix(in srgb, var(--diagram-error-border) 20%, var(--pele-bg));
}

.dg-code {
  padding-inline-end: 1em;
}

.dg-code--error {
  background: color-mix(in srgb, var(--diagram-error-border) 20%, var(--pele-bg));
}

/* On a dark page the error card's buttons take the error colors, not the blue
   of drawn cards. The state rules read these variables, so hover stays red. */
@media (prefers-color-scheme: dark) {
  .diagram-container--error {
    --diagram-btn-border: color-mix(in srgb, var(--diagram-error-border) 60%, var(--pele-bg));
    --diagram-btn-color: var(--diagram-error-color);
  }
}

@media (prefers-reduced-motion: reduce) {
  .diagram-container,
  .diagram-container::before,
  .diagramHeader,
  .diagram-toolbar,
  .diagram-face {
    transition: none;
  }
}

@media print {
  .diagramHeader,
  .diagram-container::before {
    display: none;
  }
  .diagram-container {
    border-color: transparent;
    background: transparent;
  }
  .diagram-flip {
    min-height: 0 !important;
  }
  .diagram-face {
    transition: none;
  }
  .diagram-face--back {
    display: none;
  }
  .diagram-container--flipped .diagram-face--front {
    opacity: 1;
  }
  .diagram-face--front .diagram-svg--desktop {
    display: block !important;
  }
  .diagram-face--front .diagram-svg--mobile {
    display: none !important;
  }
}
`;
