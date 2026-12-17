/* --- WEB IDL --- */
const css = String.raw;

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
    head:has(meta[name='color-scheme'][content~='dark']) + body:not(:has(input[name='color-scheme'][value='light']:checked)) :is(.idlID, .idlType, .idlSuperclass) { color: #6cb4ee; }
    head:has(meta[name='color-scheme'][content~='dark']) + body:not(:has(input[name='color-scheme'][value='light']:checked)) .idlName { color: #ff7b4f; }
    head:has(meta[name='color-scheme'][content~='dark']) + body:not(:has(input[name='color-scheme'][value='light']:checked)) .extAttr { color: #aaa; }
    head:has(meta[name='color-scheme'][content~='dark']) + body:not(:has(input[name='color-scheme'][value='light']:checked)) .idlSectionComment { color: #999; }
  }
}
@media not print {
  body:has(input[name='color-scheme'][value='dark']:checked) :is(.idlID, .idlType, .idlSuperclass) { color: #6cb4ee; }
  body:has(input[name='color-scheme'][value='dark']:checked) .idlName { color: #ff7b4f; }
  body:has(input[name='color-scheme'][value='dark']:checked) .extAttr { color: #aaa; }
  body:has(input[name='color-scheme'][value='dark']:checked) .idlSectionComment { color: #999; }
}
@media not print {
  html:has(head > link[rel~='stylesheet'][href='https://www.w3.org/StyleSheets/TR/2021/dark.css']:not([disabled]):is(:not([media]), [media=''])) :is(.idlID, .idlType, .idlSuperclass) { color: #6cb4ee; }
  html:has(head > link[rel~='stylesheet'][href='https://www.w3.org/StyleSheets/TR/2021/dark.css']:not([disabled]):is(:not([media]), [media=''])) .idlName { color: #ff7b4f; }
  html:has(head > link[rel~='stylesheet'][href='https://www.w3.org/StyleSheets/TR/2021/dark.css']:not([disabled]):is(:not([media]), [media=''])) .extAttr { color: #aaa; }
  html:has(head > link[rel~='stylesheet'][href='https://www.w3.org/StyleSheets/TR/2021/dark.css']:not([disabled]):is(:not([media]), [media=''])) .idlSectionComment { color: #999; }
}
`;
