"use strict";

import {
  flushIframes,
  makeBasicConfig,
  makeDefaultBody,
  makeRSDoc,
  makeStandardOps,
} from "../SpecHelper.js";

describe("Core — Data Include", () => {
  afterAll(flushIframes);
  // this does not test much, someone for whom this is
  // important should provide more tests
  const url = "/tests/spec/core/includer.html";

  const html = String.raw;

  /**
   * @param {string} text
   */
  function generateDataUrl(text) {
    return `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
  }

  it("includes an external file and remove the data-include attr", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: makeDefaultBody(),
    };
    const doc = await makeRSDoc(ops, url);
    const p = doc.querySelector("#includes > div > p");
    expect(p).toBeTruthy();
    expect(p.textContent).toBe("INCLUDED");
    const div = doc.querySelector("#includes > div");
    expect(div.dataset.include).toBe(undefined);
    expect(div.dataset.includeFormat).toBe(undefined);
    expect(div.dataset.oninclude).toBe(undefined);
    expect(div.dataset.dontRemove).toBe("pass");
  });

  it("replaces sections when data-include-replace is present", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: makeDefaultBody(),
    };
    const doc = await makeRSDoc(ops, url);
    const missing = doc.getElementById("this-should-be-missing");
    expect(missing).toBeNull();
    const included = doc.getElementById("replacement-test");
    expect(included).toBeTruthy();
    const heading = doc.querySelector(
      "#replacement-test > div.header-wrapper > h3"
    );
    expect(heading).toBeTruthy();
    expect(heading.textContent).toBe("Replacement");
  });

  it("gracefully handles empty data-includes", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: makeDefaultBody(),
    };
    const doc = await makeRSDoc(ops, url);
    const container = doc.getElementById("empty-include");
    expect(container).toBeTruthy();
    expect(container.textContent).toBe("");
  });

  it("shows an error and doesn't inject content when the include fails", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: makeDefaultBody(),
    };
    const doc = await makeRSDoc(ops, url);
    const container = doc.getElementById("not-found-include");
    expect(container).toBeTruthy();
    expect(container.textContent).toBe("");
    expect(container.hasAttribute("data-include")).toBe(true);
    const errors = doc.respec.errors.filter(
      err => err.plugin === "core/data-include"
    );
    expect(errors.length).toBe(1);
    expect(errors[0].message).toContain("404");
  });

  it("handles nested data-includes", async () => {
    const body = html`<section
      id="include-level-1"
      data-include="${generateDataUrl(
        html`<p>level 1</p>
          <div
            id="include-level-2"
            data-include="${generateDataUrl(html`<p>level 2</p>`)}"
            data-include-replace="true"
          ></div>`
      )}"
    ></section>`;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);

    const container = doc.querySelector("#include-level-1");
    expect(container).toBeTruthy();
    expect(container.children).toHaveSize(2);
    expect(container.querySelectorAll(":scope > p")).toHaveSize(2);
    const [p1, p2] = container.querySelectorAll("p");
    expect(p1.textContent).toBe("level 1");
    expect(p2.textContent).toBe("level 2");
  });

  it("handles nested data-includes upto depth 3", async () => {
    const body = html`<section
      id="include-level-1"
      data-include="${generateDataUrl(
        html`<p>level 1</p>
          <div
            data-include="${generateDataUrl(
              html`<p>level 2</p>
                <div
                  data-include="${generateDataUrl(
                    html`<p>level 3</p>
                      <div
                        id="data-include-unused"
                        data-include="${generateDataUrl(html`<p>level 4</p>`)}"
                      ></div>`
                  )}"
                ></div>`
            )}"
          ></div>`
      )}"
    ></section>`;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);

    const container = doc.querySelector("#include-level-1");
    expect(container).toBeTruthy();

    expect(container.querySelectorAll("p")).toHaveSize(3);
    const [p1, p2, p3] = container.querySelectorAll("p");
    expect(p1.textContent).toBe("level 1");
    expect(p2.textContent).toBe("level 2");
    expect(p3.textContent).toBe("level 3");

    expect(container.textContent).not.toContain("level 4");
    expect(container.querySelector("#data-include-unused")).toBeTruthy();
    expect(
      container
        .querySelector("#data-include-unused")
        .hasAttribute("data-include")
    ).toBeTrue();
  });

  it("includes text when data-include-format is 'text'", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: makeDefaultBody(),
    };
    const doc = await makeRSDoc(ops, url);
    const container = doc.getElementById("no-replace");
    expect(container).toBeTruthy();
    expect(container.textContent).toBe("<p>pass</p>");
  });

  it("includes a URL and processes it as markdown", async () => {
    // Data URI encoding of: "## PASS", which markdown converts to a H2 element.
    const ops = {
      config: makeBasicConfig(),
      body: `${makeDefaultBody()}<section
          id="includes"
          data-include="${generateDataUrl("## PASS")}">
        </section>`,
    };
    ops.config.format = "markdown";
    const doc = await makeRSDoc(ops);
    const h2 = doc.querySelector("#includes > div.header-wrapper > h2");
    expect(h2).toBeTruthy();
    expect(h2.textContent).toBe("1. PASS");
    expect(doc.querySelectorAll("*[data-include]")).toHaveSize(0);
  });

  it("processes single line markdown text", async () => {
    const include = `On construction, see [here](https://respec.org/)`;
    const ops = {
      config: {
        ...makeBasicConfig(),
        format: "markdown",
      },
      body: `
        <section id="abstract"></section>

        <section data-include="${generateDataUrl(
          include
        )}" data-include-format="markdown"></section>
      `,
    };
    ops.abstract = null;

    const doc = await makeRSDoc(ops);
    const anchor = doc.querySelector("section a[href*=respec]");
    expect(anchor).toBeTruthy();
    expect(anchor.href).toContain("https://respec.org/");
    // Shouldn't break other sections
    expect(doc.getElementById("abstract")).toBeTruthy();
  });

  it("keeps markup inside an included mermaid fence as diagram text", async () => {
    const diagramSource = [
      "flowchart LR",
      '  A["<img src=x onerror=window.__xss=1> & b"] --> B',
    ].join("\n");
    const include = `## Diagram\n\n\`\`\`mermaid\n${diagramSource}\n\`\`\``;
    const ops = {
      config: {
        ...makeBasicConfig(),
        format: "markdown",
      },
      body: `
        <section id="abstract"></section>

        <section id="included" data-include="${generateDataUrl(
          include
        )}" data-include-format="markdown"></section>
      `,
    };
    ops.abstract = null;

    const doc = await makeRSDoc(ops);
    expect(doc.defaultView.__xss).toBeUndefined();

    const section = doc.getElementById("included");
    expect(section).toBeTruthy();
    expect(section.querySelector("img")).toBeNull();

    const containers = doc.querySelectorAll(".diagram-container");
    expect(containers.length).toBe(1);

    const source = containers[0].querySelector(".diagram-source");
    expect(source).toBeTruthy();
    expect(source.textContent).toBe(diagramSource);
  });

  it("keeps literal entity text in an included mermaid fence unchanged", async () => {
    const diagramSource = [
      "flowchart LR",
      '  A["&lt;b&gt; &amp; &quot;x&quot;"] --> B',
    ].join("\n");
    const include = `## Diagram\n\n\`\`\`mermaid\n${diagramSource}\n\`\`\``;
    const ops = {
      config: {
        ...makeBasicConfig(),
        format: "markdown",
      },
      body: `
        <section id="abstract"></section>

        <section id="included" data-include="${generateDataUrl(
          include
        )}" data-include-format="markdown"></section>
      `,
    };
    ops.abstract = null;

    const doc = await makeRSDoc(ops);

    const section = doc.getElementById("included");
    expect(section).toBeTruthy();
    expect(section.querySelector("b")).toBeNull();
    expect(section.querySelector("img")).toBeNull();

    const containers = doc.querySelectorAll(".diagram-container");
    expect(containers.length).toBe(1);

    const source = containers[0].querySelector(".diagram-source");
    expect(source).toBeTruthy();
    expect(source.textContent).toBe(diagramSource);
    expect(source.textContent).toContain("&lt;b&gt; &amp; &quot;x&quot;");
    expect(source.textContent).not.toContain('<b> & "x"');
  });

  it("renders an included mermaid fence as an ordinary code block when diagrams is false", async () => {
    const diagramSource = ["flowchart LR", "  A[Start] --> B[End]"].join("\n");
    const include = `## Diagram\n\n\`\`\`mermaid\n${diagramSource}\n\`\`\``;
    const ops = makeStandardOps(
      { format: "markdown", diagrams: false },
      `
        <section id="abstract"></section>

        <section id="included" data-include="${generateDataUrl(
          include
        )}" data-include-format="markdown"></section>
      `
    );
    ops.abstract = null;

    const doc = await makeRSDoc(ops);
    const section = doc.querySelector("#included");
    expect(section).toBeTruthy();

    const code = section.querySelector("pre > code");
    expect(code).not.toBeNull();
    expect(code.textContent).toContain("flowchart LR");
    expect(code.textContent).toContain("A[Start] --> B[End]");
    expect(section.querySelector("figure")).toBeNull();
    expect(section.querySelector("pre.mermaid")).toBeNull();
  });

  describe("multiline markdown text", () => {
    const include = generateDataUrl(`# R

1. Rose

   Blue rose is blue

   Red rose is red

   Rose of the wasteland is violet
    `);
    it("processes multiline markdown text", async () => {
      const ops = {
        config: {
          ...makeBasicConfig(),
          format: "markdown",
        },
        body: `
          <section id="abstract"></section>

          <section data-include="${include}" data-include-format="markdown"></section>
        `,
      };
      ops.abstract = null;

      const doc = await makeRSDoc(ops);
      const li = doc.querySelector("section li");
      expect(li).toBeTruthy();
      expect(li.textContent).toContain("Rose");
      expect(li.textContent).toContain("Blue");
      expect(li.textContent).toContain("Red");
      expect(li.textContent).toContain("wasteland");
      // Shouldn't break other sections
      expect(doc.getElementById("abstract")).toBeTruthy();
    });

    it("processes multiline markdown replacement text", async () => {
      const ops = {
        config: {
          ...makeBasicConfig(),
          format: "markdown",
        },
        body: `
          <section id="abstract"></section>

          <section>

          <div data-include="${include}" data-include-format="markdown" data-include-replace></div>

          </section>
        `,
      };
      ops.abstract = null;

      const doc = await makeRSDoc(ops);
      const li = doc.querySelector("section li");
      expect(li).toBeTruthy();
      expect(li.textContent).toContain("Rose");
      expect(li.textContent).toContain("Blue");
      expect(li.textContent).toContain("Red");
      expect(li.textContent).toContain("wasteland");
      expect(li.parentElement.parentElement.localName).toBe("section");
      // Shouldn't break other sections
      expect(doc.getElementById("abstract")).toBeTruthy();
    });

    it("does not turn &gt; in raw markdown content into a blockquote", async () => {
      // Included markdown is raw text, so &gt; must stay literal.
      const includeBody = `
        ## Test

        &gt; This is not a blockquote.

        > This is a blockquote.
      `;
      const body = `<section
        id="includes"
        data-include-format="markdown"
        data-include="${generateDataUrl(includeBody)}"
      ></section>`;

      const doc = await makeRSDoc(makeStandardOps(null, body));

      const p = doc.querySelector("#includes > p");
      expect(p).toBeTruthy();
      expect(p.textContent.trim()).toBe("> This is not a blockquote.");

      const blockquote = doc.querySelector("#includes > blockquote");
      expect(blockquote).toBeTruthy();
      expect(blockquote.textContent.trim()).toBe("This is a blockquote.");
    });

    describe("entities in code of included markdown (issue 4096)", () => {
      const includeBody = [
        "## Entities",
        "",
        "Span `&rightarrow;` and `&amp;rightarrow;` and `&amp;amp;rightarrow;`.",
        "",
        "Control `&amp;` and `&lt;` and `&gt;`.",
        "",
        "```",
        "&rightarrow; &amp;rightarrow; &amp;",
        "```",
      ].join("\n");
      const body = `<section id="wrap">
        <div id="includes"
          data-include="${generateDataUrl(includeBody)}"
          data-include-format="markdown"
          data-include-replace="true"></div>
      </section>`;

      const sectionBody = body.replace(
        '<section id="wrap">',
        '<section id="wrap" data-format="markdown">'
      );
      for (const [pageKind, config, pageBody] of [
        ["is not markdown", null, body],
        ["is markdown", { format: "markdown" }, body],
        ["is not markdown but the wrapping section is", null, sectionBody],
      ]) {
        it(`keeps entity text literal in code when the page ${pageKind}`, async () => {
          const doc = await makeRSDoc(makeStandardOps(config, pageBody));
          const spans = Array.from(
            doc.querySelectorAll("#wrap p code"),
            c => c.textContent
          );
          expect(spans).toEqual([
            "&rightarrow;",
            "&amp;rightarrow;",
            "&amp;amp;rightarrow;",
            "&amp;",
            "&lt;",
            "&gt;",
          ]);
          expect(doc.querySelector("[data-raw-code]")).toBeNull();
          const block = doc.querySelector("#wrap pre code");
          expect(block.textContent.trim()).toBe(
            "&rightarrow; &amp;rightarrow; &amp;"
          );
        });
      }

      it("keeps entity text literal in a markdown section the include introduces", async () => {
        const nestedBody = [
          "Outside `&amp;` span.",
          "",
          '<section id="nested" data-format="markdown">',
          "",
          "Inside `&amp;` span.",
          "",
          "</section>",
        ].join("\n");
        const nestedPage = `<section id="wrap">
          <div id="includes"
            data-include="${generateDataUrl(nestedBody)}"
            data-include-format="markdown"
            data-include-replace="true"></div>
        </section>`;
        const doc = await makeRSDoc(makeStandardOps(null, nestedPage));
        expect(doc.querySelector("#nested code").textContent).toBe("&amp;");
        expect(doc.querySelector("#wrap > p code").textContent).toBe("&amp;");
        expect(doc.querySelector("[data-raw-code]")).toBeNull();
      });

      describe("markers after the include", () => {
        const wrap = (config, wrapAttrs, includeAttrs, text) => [
          config,
          `<section id="wrap" ${wrapAttrs}>
            <div id="includes" ${includeAttrs}
              data-include="${generateDataUrl(text)}"
              data-include-format="markdown"
              data-include-replace="true"></div>
          </section>`,
        ];
        const codes = doc =>
          Array.from(doc.querySelectorAll("#wrap p code"), c => c.textContent);

        it("leaves no marker when the replaced include has data-format=markdown and brings a section", async () => {
          const text = [
            "Outside `&amp;` span.",
            "",
            '<section id="nested" data-format="markdown">',
            "",
            "Inside `&amp;` span.",
            "",
            "</section>",
          ].join("\n");
          const [config, page] = wrap(null, "", 'data-format="markdown"', text);
          const doc = await makeRSDoc(makeStandardOps(config, page));
          expect(codes(doc)).toEqual(["&amp;", "&amp;"]);
          expect(doc.querySelector("[data-raw-code]")).toBeNull();
        });

        it("leaves no marker on code in a data-format=html section inside a brought markdown section", async () => {
          const text = [
            '<section data-format="markdown">',
            "",
            '<div id="opt-out" data-format="html">',
            "",
            "Html `&amp;` span.",
            "",
            "</div>",
            "",
            "</section>",
          ].join("\n");
          const [config, page] = wrap(null, "", "", text);
          const doc = await makeRSDoc(makeStandardOps(config, page));
          expect(codes(doc)).toEqual(["&amp;"]);
          expect(doc.querySelector("[data-raw-code]")).toBeNull();
        });

        it("leaves no marker when restructuring unwraps the only markdown section", async () => {
          const text = [
            '<section data-format="markdown">',
            "",
            "Inside `&amp;` span.",
            "",
            "</section>",
          ].join("\n");
          for (const replace of [false, true]) {
            const page = `<section id="wrap">
              <section id="includes"
                data-include="${generateDataUrl(text)}"
                data-include-format="markdown"
                ${replace ? 'data-include-replace="true"' : ""}></section>
            </section>`;
            const doc = await makeRSDoc(makeStandardOps(null, page));
            expect(
              Array.from(
                doc.querySelectorAll("#wrap p code"),
                c => c.textContent
              )
            )
              .withContext(`replace=${replace}`)
              .toEqual(["&amp;"]);
            expect(doc.querySelector("[data-raw-code]"))
              .withContext(`replace=${replace}`)
              .toBeNull();
          }
        });

        it("leaves plain code untouched when the text only mentions data-format=markdown", async () => {
          const text = 'Mentions data-format="markdown" and `&amp;` span.';
          const [config, page] = wrap(null, "", 'data-format="markdown"', text);
          const doc = await makeRSDoc(makeStandardOps(config, page));
          expect(codes(doc)).toEqual(["&amp;"]);
          expect(doc.querySelector("[data-raw-code]")).toBeNull();
        });

        it("keeps entity text literal when a markdown page include mentions data-format=markdown", async () => {
          const text = 'Mentions data-format="markdown" and `&amp;` span.';
          const [config, page] = wrap({ format: "markdown" }, "", "", text);
          const doc = await makeRSDoc(makeStandardOps(config, page));
          expect(codes(doc)).toEqual(["&amp;"]);
          expect(doc.querySelector("[data-raw-code]")).toBeNull();
        });
      });

      it("leaves no marker when the replaced include is itself the markdown section", async () => {
        // The include element is removed, so nothing converts its content again.
        const replacedBody = body.replace(
          '<div id="includes"',
          '<div id="includes" data-format="markdown"'
        );
        const doc = await makeRSDoc(makeStandardOps(null, replacedBody));
        expect(doc.querySelector("[data-raw-code]")).toBeNull();
        const spans = Array.from(
          doc.querySelectorAll("#wrap p code"),
          c => c.textContent
        );
        expect(spans[0]).toBe("&rightarrow;");
      });
    });

    it("processes markdown with unescaped html code blocks", async () => {
      const includeBody = `
        ## Test

        A paragraph.

        \`\`\`html
        <!DOCTYPE html>
        <html lang="en">
          <body>
            <div class="note">note</div>
          </body>
        </html>
        \`\`\`
      `;
      const body = `<section
        id="includes"
        data-include-format="markdown"
        data-include="${generateDataUrl(includeBody)}"
      ></section>`;

      const ops = makeStandardOps(null, body);
      const doc = await makeRSDoc(ops);

      const h2 = doc.querySelector("#includes > div.header-wrapper > h2");
      expect(h2).toBeTruthy();
      expect(h2.textContent).toContain("Test");

      const p = doc.querySelector("#includes > p");
      expect(p).toBeTruthy();
      expect(p.textContent).toBe("A paragraph.");

      const pre = doc.querySelector("#includes > pre");
      expect(pre.querySelector("code").classList).toContain("html");
      expect(pre.textContent).toContain("<!DOCTYPE html>");

      expect(doc.querySelector("#includes .note")).toBeFalsy();
    });
  });
});
