/* --- WEB IDL --- */
const css = String.raw;

// Dark IDL rules for one scope. Pass one scope per call: :is() takes the specificity of its most specific argument, which changes the cascade.
const idlDarkRules = scope => `
  ${scope} :is(.idlID, .idlType, .idlSuperclass) { color: #6cb4ee; }
  ${scope} .idlName { color: #ff7b4f; }
  ${scope} .extAttr { color: #aaa; }
  ${scope} .idlSectionComment { color: #999; }
`;

// Prettier ignore only to keep code indented from level 0.
// prettier-ignore
export default css`
pre.idl {
  padding: 1em;
  position: relative;
}

pre.idl > code {
  color: black;
  color: var(--text, black);
}

@media print {
  pre.idl {
    white-space: pre-wrap;
  }
}

.idlHeader {
  display: block;
  width: 150px;
  background: #8ccbf2;
  background: var(--def-border, #8ccbf2);
  color: #136;
  color: var(--idl-header-text, #136);
  font-family: sans-serif;
  font-weight: bold;
  margin: -1em 0 1em -1em;
  height: 28px;
  line-height: 28px;
}

.idlHeader a.self-link {
  margin-left: 0.3cm;
  text-decoration: none;
  border-bottom: none;
  color: inherit;
}

.idlID {
  font-weight: bold;
  color: #005a9c;
}

.idlType {
  color: #005a9c;
}

.idlName {
  color: #c03800;
}

.idlName a {
  color: #c03800;
  border-bottom: 1px dotted #c03800;
  text-decoration: none;
}

a.idlEnumItem {
  color: #000;
  border-bottom: 1px dotted #ccc;
  text-decoration: none;
}

.idlSuperclass {
  font-style: italic;
  color: #005a9c;
}

/*.idlParam*/

.idlParamName,
.idlDefaultValue {
  font-style: italic;
}

.extAttr {
  color: #666;
}

/*.idlSectionComment*/

.idlSectionComment {
  color: #666;
}

.idlIncludes a {
  font-weight: bold;
}

@media (prefers-color-scheme: dark) {
  @media not print {
    ${idlDarkRules("head:has(meta[name='color-scheme'][content~='dark']) + body:not(:has(input[name='color-scheme'][value='light']:checked))")}
  }
}
@media not print {
  ${idlDarkRules("body:has(input[name='color-scheme'][value='dark']:checked)")}
  ${idlDarkRules("html:has(head > link[rel~='stylesheet'][href='https://www.w3.org/StyleSheets/TR/2021/dark.css']:not([disabled]):is(:not([media]), [media=''])) ")}
}
`;
