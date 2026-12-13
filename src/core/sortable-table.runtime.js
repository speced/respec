// @ts-check
if (document.respec) {
  document.respec.ready.then(setupSortableTable);
} else {
  setupSortableTable();
}

function setupSortableTable() {
  const ASC = "ascending";
  const DESC = "descending";

  /** @type {Record<string, "ascending" | "descending" | null>} */
  const NEXT_DIR = { [ASC]: DESC, [DESC]: null };

  /** @type {WeakMap<HTMLTableElement, WeakMap<HTMLTableCellElement, "ascending" | "descending">>} */
  const STATE = new WeakMap();

  /**
   * Moving rows would change which rows a rowspan cell covers, so a <tbody>
   * with a row-spanning cell keeps its order.
   * @param {HTMLTableSectionElement} tbody
   */
  const isSortable = tbody =>
    !Array.from(tbody.rows).some(row =>
      Array.from(row.cells).some(cell => cell.rowSpan !== 1)
    );

  /**
   * A table with no <tbody> yet may get rows later, so it stays sortable.
   * @param {HTMLTableElement} table
   */
  const hasSortableBody = table =>
    !table.tBodies.length || Array.from(table.tBodies).some(isSortable);

  /**
   * @param {HTMLTableCellElement} th
   * @param {"ascending" | "descending" | null} dir
   */
  const updateButton = (th, dir) => {
    // Cache the original label before button text is appended. An empty label
    // is a valid label, so test for "not cached yet", not for "falsy".
    if (th.dataset.label === undefined) {
      th.dataset.label = th.textContent.trim();
    }

    let button = th.querySelector("button");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      th.append(button);
    }

    const icon = dir === ASC ? "▲" : dir === DESC ? "▼" : "⇕";
    const label = th.dataset.label;

    if (dir) {
      // The next click goes ascending, then descending, then back to the original order.
      const next =
        dir === ASC ? "sort descending" : "restore the original order";
      button.setAttribute(
        "aria-label",
        `Sorted ${dir} by ${label}. Click to ${next}.`
      );
      th.setAttribute("aria-sort", dir);
    } else {
      button.setAttribute("aria-label", `Sort by ${label}`);
      th.removeAttribute("aria-sort");
    }
    button.textContent = icon;
  };

  /** @type {NodeListOf<HTMLTableElement>} */
  const tables = document.querySelectorAll("table.sortable");
  tables.forEach(table => {
    if (!table.tHead) return;
    if (!hasSortableBody(table)) {
      // No row could move: offer no controls and drop a stale aria-sort.
      table.tHead
        .querySelectorAll("th[aria-sort]")
        .forEach(th => th.removeAttribute("aria-sort"));
      return;
    }
    // A saved document keeps its sorted rows and aria-sort: restore the state
    // so the next click continues from it.
    const tableState = new WeakMap();
    STATE.set(table, tableState);
    table.tHead.querySelectorAll("th").forEach(th => {
      const saved = th.getAttribute("aria-sort");
      const dir = saved === ASC || saved === DESC ? saved : null;
      if (dir) tableState.set(th, dir);
      updateButton(th, dir);
    });
  });

  /**
   * Only a header cell in the table's <thead> starts a sort; links inside it
   * keep their own behavior.
   * @param {MouseEvent} ev
   * @returns {HTMLTableCellElement | null}
   */
  const getTrigger = ev => {
    if (!(ev.target instanceof HTMLElement) || ev.target.closest("a")) {
      return null;
    }
    const th = ev.target.closest("th");
    /** @type {HTMLTableElement | null | undefined} */
    const table = th?.closest("table");
    if (
      th instanceof HTMLTableCellElement &&
      table?.matches("table.sortable") &&
      table.tHead?.contains(th) &&
      hasSortableBody(table)
    ) {
      return th;
    }
    return null;
  };

  /**
   * The first grid column a cell covers, counting merged cells (colspan).
   * @param {HTMLTableRowElement} row
   * @param {HTMLTableCellElement} cell
   */
  const columnOf = (row, cell) => {
    let column = 0;
    for (const other of Array.from(row.cells)) {
      if (other === cell) return column;
      column += other.colSpan;
    }
    return -1;
  };

  /**
   * The cell of a row that covers a grid column, counting merged cells.
   * @param {HTMLTableRowElement} row
   * @param {number} column
   */
  const cellAt = (row, column) => {
    let start = 0;
    for (const cell of Array.from(row.cells)) {
      if (column < start + cell.colSpan) return cell;
      start += cell.colSpan;
    }
    return undefined;
  };

  /**
   * Stamps original row indices so the table can be reset to its initial order.
   * @param {HTMLTableRowElement[]} rows
   */
  const stampOriginalOrder = rows => {
    rows.forEach((row, i) => {
      if (!row.dataset.sortIndex) {
        row.dataset.sortIndex = String(i);
      }
    });
  };

  document.addEventListener("click", ev => {
    const th = getTrigger(ev);
    if (!th) return;

    /** @type {HTMLTableElement | null} */
    const table = th.closest("table.sortable");
    if (!table || !table.tBodies.length) return;

    let tableState = STATE.get(table);
    if (!tableState) {
      tableState = new WeakMap();
      STATE.set(table, tableState);
    }

    const current = tableState.get(th) ?? null;
    /** @type {"ascending" | "descending" | null} */
    const next = current === null ? ASC : NEXT_DIR[current];

    if (table.tHead) {
      table.tHead.querySelectorAll("th").forEach(otherTh => {
        if (otherTh !== th) {
          tableState.delete(otherTh);
          updateButton(otherTh, null);
        }
      });
    }

    if (next === null) {
      tableState.delete(th);
    } else {
      tableState.set(th, next);
    }
    updateButton(th, next);

    /** @type {HTMLTableRowElement | null} */
    const headerRow = /** @type {HTMLTableRowElement | null} */ (
      th.closest("tr")
    );
    const colIndex = headerRow ? columnOf(headerRow, th) : -1;
    if (next !== null && colIndex === -1) return;

    /** @param {HTMLTableRowElement} row */
    const textAt = row => cellAt(row, colIndex)?.textContent?.trim() ?? "";

    // Each <tbody> is its own sorting context.
    for (const tbody of Array.from(table.tBodies)) {
      if (!isSortable(tbody)) continue;
      /** @type {HTMLTableRowElement[]} */
      const rows = Array.from(tbody.rows);
      stampOriginalOrder(rows);

      if (next === null) {
        rows.sort(
          (a, b) =>
            parseInt(/** @type {string} */ (a.dataset.sortIndex), 10) -
            parseInt(/** @type {string} */ (b.dataset.sortIndex), 10)
        );
      } else {
        const isNumeric = rows.every(row => {
          const text = textAt(row);
          return text !== "" && !isNaN(Number(text));
        });

        const dir = next === ASC ? 1 : -1;
        rows.sort((a, b) => {
          const x = textAt(a);
          const y = textAt(b);
          const cmp = isNumeric ? Number(x) - Number(y) : x.localeCompare(y);
          return dir * cmp;
        });
      }

      tbody.append(...rows);
    }
  });
}
