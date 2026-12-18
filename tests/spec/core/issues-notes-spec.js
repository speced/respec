"use strict";

import {
  flushIframes,
  makeBasicConfig,
  makeDefaultBody,
  makeRSDoc,
  makeStandardOps,
  serviceWorkerBlocked,
} from "../SpecHelper.js";

describe("Core — Issues and Notes", () => {
  afterAll(flushIframes);

  const githubConfig = {
    github: "org/repo",
    githubAPI: `${window.location.origin}/tests/data/github`,
  };

  it("treats each issue as unique", async () => {
    const body = `
      <section>
        <h2>Test issues</h2>
        <div class="issue" id=override-123 data-number=123></div>
        <div class="issue" data-number=123></div>
        <p class="issue" data-number=123></p>
        <aside class="issue" title="An issue"></aside>
      </section>
      <section id="issue-summary"></section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);
    const issues = doc.querySelectorAll(".issue");
    expect(issues).toHaveSize(4);
    const [
      overriddenIdIssue,
      firstDuplicateIssue,
      secondDuplicateIssue,
      asideIssue,
    ] = issues;
    expect(overriddenIdIssue.id).toBe("override-123");
    expect(firstDuplicateIssue.id).not.toBe(secondDuplicateIssue.id);

    const issueSummaryItems = doc.querySelectorAll("#issue-summary li a");
    expect(issueSummaryItems).toHaveSize(4);
    const [firstItem, secondItem, thirdItem, fourthItem] = issueSummaryItems;
    expect(firstItem.hash).toBe(`#${overriddenIdIssue.id}`);
    expect(secondItem.hash).toBe(`#${firstDuplicateIssue.id}`);
    expect(thirdItem.hash).toBe(`#${secondDuplicateIssue.id}`);
    expect(fourthItem.hash).toBe(`#${asideIssue.id}`);
  });
  it("should process issues and notes", async () => {
    const ops = {
      config: makeBasicConfig(),
      body:
        `${makeDefaultBody()}<section><p>BLAH <span class='issue'>ISS-INLINE</span></p>` +
        `<p class='issue' title='ISS-TIT'>ISSUE</p>` +
        `<p>BLAH <span class='issue atrisk'>ATR-INLINE</span></p>` +
        `<p class='issue atrisk' title='ATR-TIT'>FEATURE AT RISK</p>` +
        `<p>BLAH <span class='note'>NOT-INLINE</span></p>` +
        `<p class='note' title='NOT-TIT'>NOTE</p></section>`,
    };
    const doc = await makeRSDoc(ops);
    const issue = doc.querySelector("div.issue", doc);
    const piss = issue.querySelector("p");
    const atr = doc.querySelector("div.atrisk");
    const patr = atr.querySelector("p");
    const spiss = doc.querySelector("span.issue");
    const spatr = doc.querySelector("span.atrisk");
    const note = doc.querySelector("div.note");
    const pnot = note.querySelector("p");
    const spnot = doc.querySelector("span.note");

    expect(spiss.closest("div")).toBeNull();
    expect(spatr.closest("div")).toBeNull();
    expect(spnot.closest("div")).toBeNull();
    expect(issue.getAttribute("role")).toBeNull();
    expect(issue.querySelectorAll("div.issue-title")).toHaveSize(1);
    expect(issue.querySelector("div.issue-title").textContent).toBe(
      "Issue 1: ISS-TIT"
    );
    expect(piss.getAttribute("title")).toBeNull();
    expect(piss.textContent).toBe("ISSUE");
    expect(atr.querySelectorAll("div.issue-title")).toHaveSize(1);
    expect(atr.querySelector("div.issue-title").textContent).toBe(
      "(Feature at Risk) Issue 2: ATR-TIT"
    );
    expect(patr.getAttribute("title")).toBeNull();
    expect(patr.textContent).toBe("FEATURE AT RISK");

    expect(note.querySelectorAll("div.note-title")).toHaveSize(1);
    expect(note.getAttribute("role")).toBe("note");
    expect(note.querySelector("div.note-title").textContent).toBe(
      "Note: NOT-TIT"
    );

    expect(pnot.getAttribute("title")).toBeNull();
    expect(pnot.textContent).toBe("NOTE");
  });

  it("should process ednotes", async () => {
    const ops = {
      config: makeBasicConfig(),
      body:
        `${makeDefaultBody()}<section><p>BLAH <span class='ednote'>EDNOTE-INLINE</span></p>` +
        `<p class='ednote' title='EDNOTE-TIT'>EDNOTE</p></section>`,
    };
    const doc = await makeRSDoc(ops);
    const edNote = doc.querySelector("div.note");
    const pnot = edNote.querySelector("p");
    expect(edNote.querySelectorAll("div.ednote-title")).toHaveSize(1);
    expect(edNote.querySelector("div.ednote-title").textContent).toBe(
      "Editor's note: EDNOTE-TIT"
    );
    expect(pnot.getAttribute("title")).toBeNull();
    expect(pnot.textContent).toBe("EDNOTE");
  });

  it("should not treat titles of issues, notes, or ednotes as headings", async () => {
    const ops = {
      config: makeBasicConfig(),
      body:
        `${makeDefaultBody()}<section id="test">` +
        `<p class='issue' title='ISS-TIT'>ISSUE</p>` +
        `<p class='note' title='NOT-TIT'>NOTE</p>` +
        `<p class='ednote' title='EDNOTE-TIT'>EDNOTE</p>` +
        `</section>`,
    };
    const doc = await makeRSDoc(ops);
    const issueTitle = doc.querySelector("div.issue div.issue-title");
    const noteTitle = doc.querySelector("div.note div.note-title");
    const ednoteTitle = doc.querySelector("div.note div.ednote-title");

    for (const title of [issueTitle, noteTitle, ednoteTitle]) {
      expect(title.getAttribute("role")).toBeNull();
      expect(title.getAttribute("aria-level")).toBeNull();
    }
  });

  it("should process warnings", async () => {
    const ops = {
      config: makeBasicConfig(),
      body:
        `${makeDefaultBody()}<section><p>BLAH <span class='warning'>WARN-INLINE</span></p>` +
        `<p class='warning' title='WARN-TIT'>WARNING</p>` +
        `<p class='issue' title='ISS-TIT'>ISSUE</p></section>`,
    };
    const doc = await makeRSDoc(ops);
    expect(doc.querySelectorAll("section .warning")).toHaveSize(2);
    expect(doc.querySelectorAll("section .warning-title")).toHaveSize(1);
    expect(doc.querySelector("section .warning-title").textContent).toBe(
      "Warning: WARN-TIT"
    );
  });

  it("should use data-number for issue and note numbers", async () => {
    const body = `
      <section>
        <p id='i10' class='issue' data-number='10'>Numbered ISSUE</p>
        <p id='i11' class='issue' title='ISS-TIT' data-number='11'>Titled and Numbered Issue</p>
        <p id='ixx' class='issue'>Unnumbered ISSUE</p>
      </section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);
    const [i10, i11, ixx] = doc.querySelectorAll(".issue .issue-title");
    expect(i10.textContent).toBe("Issue 10");
    expect(i11.textContent).toBe("Issue 11: ISS-TIT");
    expect(ixx.textContent).toBe("Issue");
  });

  it("shows labels for github issues", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}
        <div class='issue' data-number='1540'>issue is open on github</div>
        <div class='issue' id='this-is-404' data-number='404'>this is 404</div>
        <section id='issue-summary'></section>
        `,
    };
    const doc = await makeRSDoc(ops);
    const issueDiv = doc.querySelector(".issue");
    expect(issueDiv).toBeTruthy();
    const issueTitle = doc.getElementById("h-issue");
    expect(issueTitle.textContent).toBe(
      "Issue 1540: A mock open issue for testing refactorbugblanknot-a-color"
    );

    const issueDiv404 = doc.getElementById("this-is-404");

    expect(issueDiv404).toBeTruthy();
    expect(issueDiv404.querySelector("div:not(.issue-title)").textContent).toBe(
      "this is 404"
    );

    const labels = doc.getElementsByClassName("respec-gh-label");
    expect(labels).toHaveSize(4);
    const [refactorLabel, bugLabel, blankLabel, invalidLabel] = labels;

    expect(refactorLabel.textContent).toBe("refactor");
    expect(refactorLabel.classList).toContain(
      "respec-gh-label",
      "respec-label-light"
    );
    expect(refactorLabel.style.backgroundColor).toBe("rgb(71, 244, 65)");
    expect(refactorLabel.href).toBe(
      "https://github.com/org/repo/issues/?q=is%3Aissue+is%3Aopen+label%3A%22refactor%22"
    );

    expect(bugLabel.textContent).toBe("bug");
    expect(bugLabel.classList).toContain(
      "respec-gh-label",
      "respec-label-dark"
    );
    expect(bugLabel.style.backgroundColor).toBe("rgb(244, 66, 92)");
    expect(bugLabel.href).toBe(
      "https://github.com/org/repo/issues/?q=is%3Aissue+is%3Aopen+label%3A%22bug%22"
    );

    expect(blankLabel.textContent).toBe("blank");
    expect(blankLabel.classList).toContain(
      "respec-gh-label",
      "respec-label-dark"
    );
    expect(blankLabel.href).toBe(
      "https://github.com/org/repo/issues/?q=is%3Aissue+is%3Aopen+label%3A%22blank%22"
    );

    expect(invalidLabel.textContent).toBe("not-a-color");
    expect(invalidLabel.classList).toContain(
      "respec-gh-label",
      "respec-label-dark"
    );
    expect(invalidLabel.href).toBe(
      "https://github.com/org/repo/issues/?q=is%3Aissue+is%3Aopen+label%3A%22not-a-color%22"
    );

    // Invalid colors fall back to #f6f8fa (GitHub's default gray)
    expect(blankLabel.style.backgroundColor).toBe("rgb(246, 248, 250)");
    expect(invalidLabel.style.backgroundColor).toBe("rgb(246, 248, 250)");
    expect(invalidLabel.getAttribute("style")).not.toContain(
      "this is not a color"
    );
  });

  it("should link to external issue tracker", async () => {
    const issueBaseConfig = {
      editors: [
        {
          name: "Gregg Kellogg",
        },
      ],
      issueBase: "http://example.com/issues/",
      specStatus: "FPWD",
      shortName: "foo",
    };
    const ops = {
      config: issueBaseConfig,
      body: `${makeDefaultBody()}<section><p class='issue' data-number='10'>ISSUE</p></section>`,
    };
    const doc = await makeRSDoc(ops);
    const iss = doc.querySelector("div.issue");
    const piss = iss.querySelector("p");
    expect(iss.querySelectorAll("div.issue-title")).toHaveSize(1);
    expect(iss.querySelector("div.issue-title").textContent).toBe("Issue 10");
    expect(iss.querySelector("div.issue-title a").getAttribute("href")).toBe(
      `${issueBaseConfig.issueBase}10`
    );
    expect(piss.getAttribute("title")).toBeNull();
    expect(piss.textContent).toBe("ISSUE");
  });

  it("marks closed issues as closed in the spec", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}
        <div class='issue' id='this-should-exist' data-number='1548'>issue is closed on github</div>
        <div class='issue' data-number='1540'>issue is open on github</div>
        <div class='issue' id='i-should-be-here-too'>regular issue</div>
        <div class='issue' id='this-is-404' data-number='404'>this is 404</div>
        <section id='issue-summary'></section>
      `,
    };
    // Firefox computes no styles inside a hidden iframe.
    const doc = await makeRSDoc(ops, null, "display: block");
    const issueDiv1 = doc.getElementById("this-should-exist");
    expect(issueDiv1).toBeTruthy();
    expect(issueDiv1.classList).toContain("closed");

    const issueDiv2 = doc.getElementById("issue-container-number-1540");
    expect(issueDiv2).toBeTruthy();
    const issueDiv3 = doc.getElementById("i-should-be-here-too");
    expect(issueDiv3).toBeTruthy();
    const summarySection = doc.getElementById("issue-summary");
    expect(summarySection).toBeTruthy();
    const { textContent } = summarySection.querySelector(
      "[href='#issue-container-number-1540']"
    );
    expect(textContent).toBe("Issue 1540");

    const closedLink = summarySection.querySelector(
      "[href='#this-should-exist']"
    );
    const closedItem = closedLink.closest("li");
    expect(closedItem.classList).toContain("closed");
    expect(getComputedStyle(closedItem).textDecorationLine).toContain(
      "line-through"
    );
    expect(getComputedStyle(closedItem).opacity).toBe("1");
    expect(closedLink.textContent).toContain("(Closed)");
    // The label is text in the page, so a translation can replace it.
    expect(getComputedStyle(closedLink, "::after").content).not.toContain(
      "Closed"
    );
    for (const id of [
      "issue-container-number-1540",
      "i-should-be-here-too",
      "this-is-404",
    ]) {
      const link = summarySection.querySelector(`[href='#${id}']`);
      const item = link.closest("li");
      expect(item.getAttribute("class")).withContext(id).toBeNull();
      expect(getComputedStyle(item).textDecorationLine)
        .withContext(id)
        .toBe("none");
      expect(link.textContent).withContext(id).not.toContain("(Closed)");
    }

    const issueDiv404 = doc.getElementById("this-is-404");
    expect(issueDiv404).toBeTruthy();
    expect(issueDiv404.querySelector("div:not(.issue-title)").textContent).toBe(
      "this is 404"
    );
  });

  it("sets aria-label to reflect the labels from Github", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}
        <div class='issue' data-number='1548'>no aria-label for this</div>
        <div class='issue' data-number='1540'>this should have aria-labels</div>
      `,
    };
    const doc = await makeRSDoc(ops);
    expect(doc.querySelectorAll("div.issue")).toHaveSize(2);
    expect(
      doc.querySelector("div#issue-container-number-1548 [aria-label]")
    ).toBeNull();
    const labels = doc.querySelectorAll(
      "div#issue-container-number-1540 a[aria-label^='GitHub label']"
    );
    expect(labels).toHaveSize(4);
  });
  it("renders the original issue post in an empty issue block", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}<div class='issue' id='issue1540' data-number='1540'></div>`,
    };
    const doc = await makeRSDoc(ops);
    const issueDiv1 = doc.getElementById("issue1540");
    expect(issueDiv1).toBeTruthy();
    expect(issueDiv1.textContent).toBe(
      "Issue 1540: A mock open issue for testing refactorbugblanknot-a-colorThe issue contentThe second paragraph"
    );
  });

  it("warns when a fetched issue body has a githubusercontent image", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}<div class='issue' id='issue1550' data-number='1550'></div>`,
    };
    const doc = await makeRSDoc(ops);
    const warnings = doc.respec.warnings.filter(
      warning => warning.plugin === "core/issues-notes"
    );
    expect(doc.querySelector("#issue1550 img")).toBeTruthy();
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("githubusercontent.com");
    expect(warnings[0].message).toContain("1550");
    expect(warnings[0].hint).toContain("inside the issue block");
    expect(warnings[0].hint).toContain("empty");
    // The image request is answered by the test service worker, not GitHub.
    const image = doc.querySelector("#issue1550 img");
    expect(await serviceWorkerBlocked()).toContain(image.src);
  });

  it("looks at the image hostname, not the whole src", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}<div class='issue' data-number='1552'></div>`,
    };
    const doc = await makeRSDoc(ops);
    const warnings = doc.respec.warnings.filter(
      warning => warning.plugin === "core/issues-notes"
    );
    expect(doc.querySelector("img[src*='githubusercontent.com']")).toBeTruthy();
    expect(warnings).toHaveSize(0);
  });

  it("warns for a githubusercontent host that ends in a dot", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}<div class='issue' data-number='1554'></div>`,
    };
    const doc = await makeRSDoc(ops);
    const warnings = doc.respec.warnings.filter(
      warning => warning.plugin === "core/issues-notes"
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("1554");
    expect(await serviceWorkerBlocked()).toContain(
      doc.querySelector("img[src$='c.png']").src
    );
  });

  it("warns for a githubusercontent host written in capitals", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}<div class='issue' data-number='1553'></div>`,
    };
    const doc = await makeRSDoc(ops);
    const warnings = doc.respec.warnings.filter(
      warning => warning.plugin === "core/issues-notes"
    );
    expect(warnings).toHaveSize(1);
    expect(warnings[0].message).toContain("1553");
  });

  it("does not warn when fetched issue bodies have no githubusercontent image", async () => {
    const ops = {
      config: githubConfig,
      body: `${makeDefaultBody()}<div class='issue' data-number='1551'></div><div class='issue' data-number='1540'></div>`,
    };
    const doc = await makeRSDoc(ops);
    const warnings = doc.respec.warnings.filter(
      warning => warning.plugin === "core/issues-notes"
    );
    expect(
      doc.querySelector("img[src='/tests/data/github/clean.png']")
    ).toBeTruthy();
    expect(warnings).toHaveSize(0);
  });

  it("should link to external issue tracker for features at risk", async () => {
    const atRiskBaseConfig = {
      editors: [
        {
          name: "Markus Lanthaler",
        },
      ],
      issueBase: "http://example.com/issues/",
      atRiskBase: "http://example.com/atrisk/",
      specStatus: "FPWD",
      shortName: "foo",
    };
    const ops = {
      config: atRiskBaseConfig,
      body: `${makeDefaultBody()}<section><p class='issue atrisk' data-number='10'>FEATURE AT RISK</p></section>`,
    };
    const doc = await makeRSDoc(ops);
    const iss = doc.querySelector("div.atrisk");
    const piss = iss.querySelector("p");
    expect(iss.querySelectorAll("div.issue-title")).toHaveSize(1);
    expect(iss.querySelector("div.issue-title").textContent).toBe(
      "(Feature at Risk) Issue 10"
    );
    expect(iss.querySelector("div.issue-title a").getAttribute("href")).toBe(
      `${atRiskBaseConfig.atRiskBase}10`
    );
    expect(piss.getAttribute("title")).toBeNull();
    expect(piss.textContent).toBe("FEATURE AT RISK");
  });

  it("should link to GitHub issue tracker for features at risk", async () => {
    const config = {
      github: "https://github.com/org/repo",
      githubAPI: `${window.location.origin}/tests/data/github`,
    };
    const ops = {
      config,
      body: `${makeDefaultBody()}<section><p class='issue atrisk' data-number='1540'>FEATURE AT RISK</p></section>`,
    };
    const doc = await makeRSDoc(ops);
    const issue = doc.querySelector("div.atrisk");
    const issueTitles = issue.querySelectorAll("div.issue-title");
    expect(issueTitles).toHaveSize(1);
    expect(issueTitles[0].querySelector("a").getAttribute("href")).toBe(
      `${config.github}/issues/1540`
    );
  });
  it("localizes issues summary", async () => {
    const ops = {
      config: makeBasicConfig(),
      htmlAttrs: {
        lang: "es",
      },
      body: `
      <section>
        <h2>Test Issues</h2>
        <p class="issue" data-number=123></p>
      </section>
      <section id="issue-summary"></section>
      `,
    };
    const doc = await makeRSDoc(ops);
    const { textContent } = doc.querySelector(
      "#issue-summary > div.header-wrapper > h2"
    );
    expect(doc.documentElement.lang).toBe("es");
    expect(textContent).toContain("Resumen de la cuestión");
  });
  it("shows issue-summary section with heading provided", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: `
      <section>
        <h2>Test Issues</h2>
        <p class="issue" data-number=123></p>
      </section>
      <section id="issue-summary">
        <h2>Open Issues</h2>
        <p>Here you will find all open issues</p>
      </section>
      `,
    };
    const doc = await makeRSDoc(ops);
    const h2 = doc.querySelector("#issue-summary > div.header-wrapper > h2");
    expect(h2.innerText).toContain("Open Issues");
    const p = doc.querySelector("#issue-summary p");
    expect(p.innerText).toContain("Here you will find all open issues");
  });
  it("shows issue-summary section with paragraph and default heading when only <p> is defined", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: `
      <section>
        <h2>Test Issues</h2>
        <p class="issue" data-number=123></p>
      </section>
      <section id="issue-summary">
        <p>Here you will find all issues summary</p>
        <div class="note">This is a note</div>
        <section>
          <h3>This is not the heading of issue-summary</h3>
        </section>
      </section>
      `,
    };
    const doc = await makeRSDoc(ops);
    const h2 = doc.querySelector("#issue-summary > div.header-wrapper > h2");
    expect(h2.innerText).toContain("Issue summary");
    const p = doc.querySelector("#issue-summary p");
    expect(p.innerText).toContain("Here you will find all issues summary");
    const div = doc.querySelector("#issue-summary div:last-child");
    expect(div.textContent).toContain("This is a note");
    // Headings other than top level heading should not be detected as issue summary heading
    const h3 = doc.querySelector("#issue-summary section h3");
    expect(h3.innerText).toContain("This is not the heading of issue-summary");
  });
  it("should not produce HTML embedded within SVG", async () => {
    const ops = {
      config: makeBasicConfig(),
      body: `
      <p class="note">This is a note that should be selected</p>
      <svg version="1.1"
           width="300" height="200"
           xmlns="http://www.w3.org/2000/svg">
        <!-- this element should not be selected even with the "note" class -->
        <rect width="100%" height="100%" fill="red" class="note" />
      </svg>`,
    };

    const doc = await makeRSDoc(ops);
    // <div> is not a valid child of <svg>, so if it appears there it means ReSpec has added it.
    const svgNote = doc.querySelector("svg div");
    expect(svgNote).toBeNull();
  });
});
