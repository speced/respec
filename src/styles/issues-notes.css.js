/* --- ISSUES/NOTES --- */
const css = String.raw;

// Prettier ignore only to keep code indented from level 0.
// prettier-ignore
export default css`
.issue-label {
  text-transform: initial;
}

.warning > p:first-child {
  margin-top: 0;
}
.warning {
  padding: 0.5em;
  border-inline-start-width: 0.5em;
  border-inline-start-style: solid;
}
span.warning {
  padding: 0.1em 0.5em 0.15em;
}

.issue.closed span.issue-number {
  text-decoration: line-through;
}

.issue.closed span.issue-number::after {
  content: " (Closed)";
  font-size: smaller;
}

#issue-summary li.closed {
  text-decoration: line-through;
}

#issue-summary li.closed .closed-status {
  font-size: smaller;
}

.warning {
  border-color: #f11;
  border-color: var(--warning-border, #f11);
  border-width: 0.2em;
  border-style: solid;
  background: #fbe9e9;
  background: var(--warning-bg, #fbe9e9);
  color: black;
  color: var(--text, black);
}

.warning-title:before {
  content: "⚠"; /*U+26A0 WARNING SIGN*/
  font-size: 1.3em;
  float: inline-start;
  padding-inline-end: 0.3em;
  margin-top: -0.3em;
}

li.task-list-item {
  list-style: none;
}

input.task-list-item-checkbox {
  margin-block: 0 0.25em;
  margin-inline: -1.6em 0.35em;
  vertical-align: middle;
}

.issue a.respec-gh-label {
  padding: 5px;
  margin: 0 2px 0 2px;
  font-size: 10px;
  text-transform: none;
  text-decoration: none;
  font-weight: bold;
  border-radius: 4px;
  position: relative;
  bottom: 2px;
  border: none;
  display: inline-block;
}
`;
