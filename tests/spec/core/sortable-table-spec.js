"use strict";

import {
  flushIframes,
  getExportedDoc,
  makeRSDoc,
  makeStandardOps,
} from "../SpecHelper.js";

describe("Core — sortable-table", () => {
  afterAll(flushIframes);

  /**
   * @param {HTMLElement} el
   */
  function click(el) {
    el.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true })
    );
  }

  /**
   * The runtime defers setup via document.respec.ready.then(), so we must
   * flush the iframe's pending microtasks before interacting with buttons.
   * @param {Document} doc
   */
  async function flushRuntime(doc) {
    await new Promise(r => doc.defaultView.setTimeout(r, 0));
  }

  const sortableBody = `
    <section>
      <h2>Test Section</h2>
      <table class="sortable">
        <thead>
          <tr>
            <th>Name</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Charlie</td><td>3</td></tr>
          <tr><td>Alice</td><td>1</td></tr>
          <tr><td>Bob</td><td>2</td></tr>
        </tbody>
      </table>
    </section>
  `;

  describe("module bootstrap", () => {
    it("does not run when no sortable table is present", async () => {
      const body = `<table><tr><td>plain table</td></tr></table>`;
      const ops = makeStandardOps(null, body);
      const doc = await makeRSDoc(ops);
      const script = doc.getElementById("respec-sortable-table");
      expect(script).toBeNull();
    });

    it("injects the runtime script when a sortable table exists", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      const script = doc.getElementById("respec-sortable-table");
      expect(script).not.toBeNull();
    });

    it("injects a <style> element for sortable-table CSS", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      const headStyles = [...doc.querySelectorAll("head style")];
      const found = headStyles.some(s => s.textContent.includes(".sortable"));
      expect(found).toBeTrue();
    });
  });

  describe("sort buttons", () => {
    it("adds a sort button to each <th> in the sortable table", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const ths = doc.querySelectorAll("table.sortable thead th");
      for (const th of ths) {
        const btn = th.querySelector("button");
        expect(btn).not.toBeNull();
      }
    });

    it("buttons start with aria-label 'Sort by <column>'", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const ths = [...doc.querySelectorAll("table.sortable thead th")];
      const btn0 = ths[0].querySelector("button");
      expect(btn0.getAttribute("aria-label")).toBe("Sort by Name");
    });

    it("does not add sort buttons to non-sortable tables", async () => {
      const body = `
        ${sortableBody}
        <table class="plain">
          <thead><tr><th>Foo</th></tr></thead>
          <tbody><tr><td>bar</td></tr></tbody>
        </table>
      `;
      const ops = makeStandardOps(null, body);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const plainThBtn = doc.querySelector("table.plain thead th button");
      expect(plainThBtn).toBeNull();
    });
  });

  describe("aria-sort attribute", () => {
    it("has no aria-sort before any click", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const th = doc.querySelector("table.sortable thead th");
      expect(th.hasAttribute("aria-sort")).toBeFalse();
    });

    it("sets aria-sort='ascending' after first click", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const th = doc.querySelector("table.sortable thead th");
      click(th.querySelector("button"));
      expect(th.getAttribute("aria-sort")).toBe("ascending");
    });

    it("sets aria-sort='descending' after second click", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const th = doc.querySelector("table.sortable thead th");
      const btn = th.querySelector("button");
      click(btn);
      click(btn);
      expect(th.getAttribute("aria-sort")).toBe("descending");
    });

    it("removes aria-sort and restores order after third click", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const th = doc.querySelector("table.sortable thead th");
      const btn = th.querySelector("button");
      click(btn);
      click(btn);
      click(btn);
      expect(th.hasAttribute("aria-sort")).toBeFalse();
    });

    it("resets aria-sort on other columns when a new column is clicked", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const [th0, th1] = doc.querySelectorAll("table.sortable thead th");
      click(th0.querySelector("button"));
      expect(th0.getAttribute("aria-sort")).toBe("ascending");
      click(th1.querySelector("button"));
      expect(th1.getAttribute("aria-sort")).toBe("ascending");
      expect(th0.hasAttribute("aria-sort")).toBeFalse();
    });
  });

  describe("text sort", () => {
    it("sorts rows ascending (A→Z) on first click", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const th = doc.querySelector("table.sortable thead th");
      click(th.querySelector("button"));
      const rows = [...doc.querySelectorAll("table.sortable tbody tr")];
      const names = rows.map(r => r.cells[0].textContent.trim());
      expect(names).toEqual(["Alice", "Bob", "Charlie"]);
    });

    it("sorts rows descending (Z→A) on second click", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const th = doc.querySelector("table.sortable thead th");
      const btn = th.querySelector("button");
      click(btn);
      click(btn);
      const rows = [...doc.querySelectorAll("table.sortable tbody tr")];
      const names = rows.map(r => r.cells[0].textContent.trim());
      expect(names).toEqual(["Charlie", "Bob", "Alice"]);
    });

    it("restores original row order on third click (reset)", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const th = doc.querySelector("table.sortable thead th");
      const btn = th.querySelector("button");
      click(btn);
      click(btn);
      click(btn);
      const rows = [...doc.querySelectorAll("table.sortable tbody tr")];
      const names = rows.map(r => r.cells[0].textContent.trim());
      expect(names).toEqual(["Charlie", "Alice", "Bob"]);
    });
  });

  describe("numeric sort", () => {
    it("sorts numeric columns by numeric value, not lexicographic order", async () => {
      const ops = makeStandardOps(null, sortableBody);
      const doc = await makeRSDoc(ops);
      await flushRuntime(doc);
      const ths = [...doc.querySelectorAll("table.sortable thead th")];
      const scoreBtn = ths[1].querySelector("button");
      click(scoreBtn);
      const rows = [...doc.querySelectorAll("table.sortable tbody tr")];
      const scores = rows.map(r => r.cells[1].textContent.trim());
      expect(scores).toEqual(["1", "2", "3"]);
    });

    it("compares numbers by value even when digit counts differ", async () => {
      const body = `
        <table class="sortable">
          <thead><tr><th>Score</th></tr></thead>
          <tbody>
            <tr><td>10</td></tr>
            <tr><td>9</td></tr>
            <tr><td>100</td></tr>
          </tbody>
        </table>
      `;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      click(doc.querySelector("table.sortable thead th button"));
      const scores = [...doc.querySelectorAll("table.sortable tbody tr")].map(
        r => r.cells[0].textContent.trim()
      );
      expect(scores).toEqual(["9", "10", "100"]);
    });
  });

  describe("tables with several <tbody> sections", () => {
    it("sorts each <tbody> on its own", async () => {
      const body = `
        <table class="sortable">
          <thead><tr><th>Name</th></tr></thead>
          <tbody>
            <tr><td>Charlie</td></tr>
            <tr><td>Alice</td></tr>
          </tbody>
          <tbody>
            <tr><td>Zed</td></tr>
            <tr><td>Bob</td></tr>
          </tbody>
        </table>
      `;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      click(doc.querySelector("table.sortable thead th button"));
      const [first, second] = [...doc.querySelectorAll("table.sortable tbody")];
      const names = tbody =>
        [...tbody.rows].map(r => r.cells[0].textContent.trim());
      expect(names(first)).toEqual(["Alice", "Charlie"]);
      expect(names(second)).toEqual(["Bob", "Zed"]);
    });
  });

  describe("merged cells", () => {
    it("sorts the column a header sits over, not its position among the cells", async () => {
      const body = `
        <table class="sortable">
          <thead><tr><th colspan="2">Person</th><th>Score</th></tr></thead>
          <tbody>
            <tr><td>A</td><td>x</td><td>3</td></tr>
            <tr><td>B</td><td>y</td><td>1</td></tr>
            <tr><td colspan="2">C</td><td>2</td></tr>
          </tbody>
        </table>
      `;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      const score = doc.querySelectorAll("table.sortable thead th")[1];
      click(score.querySelector("button"));
      const rows = [...doc.querySelectorAll("table.sortable tbody tr")];
      expect(rows.map(r => r.cells[0].textContent.trim())).toEqual([
        "B",
        "C",
        "A",
      ]);
    });
  });

  describe("cells that span rows", () => {
    it("leaves a <tbody> with a rowspan in its original order", async () => {
      const body = `
        <table class="sortable">
          <thead><tr><th>Group</th><th>Score</th></tr></thead>
          <tbody>
            <tr><td rowspan="2">G</td><td>2</td></tr>
            <tr><td>1</td></tr>
            <tr><td>H</td><td>3</td></tr>
          </tbody>
          <tbody>
            <tr><td>Z</td><td>9</td></tr>
            <tr><td>Y</td><td>8</td></tr>
          </tbody>
        </table>
      `;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      const score = doc.querySelectorAll("table.sortable thead th")[1];
      click(score.querySelector("button"));
      const [spanning, plain] = [
        ...doc.querySelectorAll("table.sortable tbody"),
      ];
      const scores = tbody =>
        [...tbody.rows].map(r =>
          r.cells[r.cells.length - 1].textContent.trim()
        );
      expect(scores(spanning)).toEqual(["2", "1", "3"]);
      expect(scores(plain)).toEqual(["8", "9"]);
    });
  });

  describe("a table where no <tbody> can sort", () => {
    const body = `
      <table class="sortable">
        <thead><tr><th>Group</th><th>Score</th></tr></thead>
        <tbody>
          <tr><td rowspan="2">G</td><td>2</td></tr>
          <tr><td>1</td></tr>
        </tbody>
      </table>
    `;

    it("gets no sort buttons and no aria-sort after a click", async () => {
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      expect(doc.querySelectorAll("table.sortable thead button").length).toBe(
        0
      );
      const score = doc.querySelectorAll("table.sortable thead th")[1];
      click(score);
      expect(score.hasAttribute("aria-sort")).toBeFalse();
    });

    it("drops a stale aria-sort from a saved table", async () => {
      const saved = body.replace(
        "<th>Score</th>",
        '<th aria-sort="ascending">Score</th>'
      );
      const doc = await makeRSDoc(makeStandardOps(null, saved));
      await flushRuntime(doc);
      expect(doc.querySelector("table.sortable [aria-sort]")).toBeNull();
    });

    it("keeps its buttons on a table that has no <tbody> yet", async () => {
      const headOnly =
        '<table class="sortable"><thead><tr><th>Score</th></tr></thead></table>';
      const doc = await makeRSDoc(makeStandardOps(null, headOnly));
      await flushRuntime(doc);
      const table = doc.querySelector("table.sortable");
      expect(table.querySelectorAll("thead button").length).toBe(1);
      table.insertAdjacentHTML(
        "beforeend",
        "<tbody><tr><td>2</td></tr><tr><td>1</td></tr></tbody>"
      );
      click(table.querySelector("thead button"));
      expect([...table.tBodies[0].rows].map(r => r.textContent)).toEqual([
        "1",
        "2",
      ]);
    });

    it("keeps its buttons when another <tbody> can sort", async () => {
      const mixed = body.replace(
        "</table>",
        "<tbody><tr><td>Z</td><td>9</td></tr><tr><td>Y</td><td>8</td></tr></tbody></table>"
      );
      const doc = await makeRSDoc(makeStandardOps(null, mixed));
      await flushRuntime(doc);
      const score = doc.querySelectorAll("table.sortable thead th")[1];
      click(score.querySelector("button"));
      expect(score.getAttribute("aria-sort")).toBe("ascending");
      const second = doc.querySelectorAll("table.sortable tbody")[1];
      expect([...second.rows].map(r => r.cells[1].textContent)).toEqual([
        "8",
        "9",
      ]);
    });
  });

  describe("what a click can start", () => {
    const body = `
      <table class="sortable">
        <thead><tr><th><a href="#elsewhere">Name</a></th></tr></thead>
        <tbody>
          <tr><th scope="row">Charlie</th></tr>
          <tr><th scope="row">Alice</th></tr>
        </tbody>
      </table>
    `;
    const order = doc =>
      [...doc.querySelectorAll("table.sortable tbody th")].map(th =>
        th.textContent.trim()
      );

    it("ignores clicks on row headers in the body", async () => {
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      click(doc.querySelector("table.sortable tbody th"));
      expect(order(doc)).toEqual(["Charlie", "Alice"]);
      expect(doc.querySelector("table.sortable tbody th button")).toBeNull();
    });

    it("leaves a link inside a header cell alone", async () => {
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      click(doc.querySelector("table.sortable thead th a"));
      expect(order(doc)).toEqual(["Charlie", "Alice"]);
    });
  });

  describe("button labels", () => {
    it("keeps the label of an empty header cell empty", async () => {
      const body = `
        <table class="sortable">
          <thead><tr><th></th><th>Name</th></tr></thead>
          <tbody><tr><td>x</td><td>b</td></tr><tr><td>y</td><td>a</td></tr></tbody>
        </table>
      `;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      await flushRuntime(doc);
      const [emptyTh, nameTh] = doc.querySelectorAll("table.sortable thead th");
      click(emptyTh.querySelector("button"));
      click(nameTh.querySelector("button"));
      click(emptyTh.querySelector("button"));
      expect(emptyTh.dataset.label).toBe("");
      expect(
        emptyTh.querySelector("button").getAttribute("aria-label")
      ).not.toContain("⇕");
    });

    it("says the next click restores the original order after a descending sort", async () => {
      const doc = await makeRSDoc(makeStandardOps(null, sortableBody));
      await flushRuntime(doc);
      const button = doc.querySelector("table.sortable thead th button");
      click(button);
      click(button);
      expect(button.getAttribute("aria-label")).toBe(
        "Sorted descending by Name. Click to restore the original order."
      );
    });
  });

  describe("exported document", () => {
    it("keeps the sort state of a saved, sorted table", async () => {
      const doc = await makeRSDoc(makeStandardOps(null, sortableBody));
      await flushRuntime(doc);
      const button = doc.querySelector("table.sortable thead th button");
      click(button);
      click(button);
      const exported = await getExportedDoc(doc);
      await flushRuntime(exported);
      const th = exported.querySelector("table.sortable thead th");
      const names = () =>
        Array.from(exported.querySelectorAll("tbody tr td:first-child")).map(
          td => td.textContent
        );
      expect(th.getAttribute("aria-sort")).toBe("descending");
      expect(th.querySelector("button").textContent).toBe("\u25BC");
      expect(names()).toEqual(["Charlie", "Bob", "Alice"]);
      // The next click restores the original order, not an ascending sort.
      click(th.querySelector("button"));
      expect(th.hasAttribute("aria-sort")).toBeFalse();
      expect(names()).toEqual(["Charlie", "Alice", "Bob"]);
    });
  });
});
