"use strict";

import {
  errorFilters,
  flushIframes,
  makeRSDoc,
  makeStandardOps,
} from "../SpecHelper.js";

import { cgRedesignStatus } from "../../../src/w3c/headers.js";
import { seedGroupCache } from "../respec-cache-helper.js";

const cgIdentityErrors = errorFilters.filter("w3c/cg-identity");
const defaultErrors = errorFilters.filter("w3c/defaults");
const headerErrors = errorFilters.filter("w3c/headers");

const BASE = "https://incubation.w3.org/assets/specs-2026/";
const INCUBATION = "https://incubation.w3.org/";
const STYLES = ["css/base.css", "css/cg-spec.css", "css/dark.css"];
const SCRIPTS = ["js/cg-fixup.js", "js/dark.js", "js/cg-metadata.js"];

const sheet = path => `link[rel~="stylesheet"][href="${BASE}${path}"]`;

// Parse rather than load the export. `getExportedDoc` puts the result in an
// iframe, where the three cg-spec-assets scripts run again and immediately undo
// what is being asserted -- they are doing their job, on what has become a live
// document for a new reader. What ships is the markup, so assert on that.
const exportedDoc = async doc =>
  new DOMParser().parseFromString(await doc.respec.toHTML(), "text/html");

const cgOps = (config = {}) =>
  makeStandardOps({
    specStatus: "CG-LIVING",
    group: "wicg",
    shortName: "scheduling-apis",
    ...config,
  });

const norm = el => el.textContent.replace(/\s+/g, " ").trim();

// The notice the usage guidance section repeats at the foot, as opposed to
// the one in the header box.
const footNotice = (doc, notice) =>
  doc
    .getElementById("usage-guidance")
    .closest("section")
    .querySelector(`.${notice}`);

const regionsOf = doc =>
  [...doc.querySelectorAll("[data-cg-region]")].map(el => el.dataset.cgRegion);

// The `<dd>`s belonging to one `<dt>`: its following siblings up to the next
// `<dt>`. `#id ~ dd` would take the other entries of the list too.
const definitionsOf = (doc, id) => {
  const dds = [];
  let node = doc.getElementById(id)?.nextElementSibling;
  for (; node?.localName === "dd"; node = node.nextElementSibling) {
    dds.push(node);
  }
  return dds;
};

// The four variants of the header box
const VARIANTS = [
  {
    label: "a draft living specification",
    config: { specStatus: "CG-LIVING", cgMaturity: "draft" },
    tag: "Draft",
    notice: "box--information",
    regions: [
      "last-edited",
      "progress",
      "browser-support",
      "living-spec",
      "usage-guidance",
    ],
    getInvolved: true,
    agreement: "Contributor License Agreement",
    endorsement: "This specification is not endorsed by W3C.",
  },
  {
    label: "a transferred living specification",
    config: {
      specStatus: "CG-LIVING",
      cgMaturity: "transferred",
      transferredTo: "WHATWG",
    },
    tag: "Transferred",
    notice: "box--information",
    regions: ["living-spec"],
    getInvolved: true,
    agreement: "Contributor License Agreement",
    endorsement: "This specification itself is not endorsed by W3C.",
  },
  {
    label: "an unmaintained living specification",
    config: { specStatus: "CG-LIVING", cgMaturity: "unmaintained" },
    tag: "Unmaintained",
    notice: "box--warning",
    regions: ["living-spec"],
    getInvolved: false,
    agreement: "Contributor License Agreement",
    endorsement: "This specification is not endorsed by W3C.",
  },
  {
    label: "a snapshot",
    config: { specStatus: "CG-SNAPSHOT" },
    tag: null,
    notice: "box--information",
    regions: ["living-spec", "living-spec"],
    getInvolved: true,
    agreement: "Final Specification Agreement",
    endorsement: "This specification is not endorsed by W3C.",
  },
];

describe("W3C — CG specification redesign", () => {
  afterAll(flushIframes);
  beforeAll(seedGroupCache);

  describe("identity metadata", () => {
    const TYPES = [
      ["CG-LIVING", "living"],
      ["CG-SNAPSHOT", "snapshot"],
    ];
    for (const [specStatus, type] of TYPES) {
      it(`declares ${specStatus} as a "${type}" document`, async () => {
        const doc = await makeRSDoc(cgOps({ specStatus }));
        expect(doc.querySelector("meta[name='cg-spec-type']").content).toBe(
          type
        );
        expect(
          doc.querySelector("meta[name='cg-spec-shortname']").content
        ).toBe("scheduling-apis");
        expect(doc.querySelector("meta[name='cg-spec-maturity']").content).toBe(
          "draft"
        );
        expect(cgIdentityErrors(doc)).toHaveSize(0);
      });
    }

    it("takes the shortname from the final value, after core/github has set it", async () => {
      // core/github runs after w3c/style but before w3c/cg-identity, and derives
      // shortName from the repository when the author has not set one.
      const ops = cgOps({
        shortName: undefined,
        github: "WICG/scheduling-apis",
      });
      const doc = await makeRSDoc(ops);
      expect(doc.querySelector("meta[name='cg-spec-shortname']").content).toBe(
        "scheduling-apis"
      );
      expect(cgIdentityErrors(doc)).toHaveSize(0);
    });

    it("errors and emits no identity at all when there is no shortName", async () => {
      const ops = cgOps({ shortName: undefined });
      const doc = await makeRSDoc(ops);
      const errors = cgIdentityErrors(doc);
      expect(errors).toHaveSize(1);
      expect(errors[0].message).toContain("shortName");
      // A half-written identity would have cg-metadata.js look up nothing, or
      // worse, the wrong spec.
      expect(doc.querySelector("meta[name='cg-spec-type']")).toBeNull();
      expect(doc.querySelector("meta[name='cg-spec-shortname']")).toBeNull();
      expect(doc.querySelector("meta[name='cg-spec-maturity']")).toBeNull();
    });

    it("says nothing about CG identity on a document that is not one", async () => {
      const doc = await makeRSDoc(
        makeStandardOps({ specStatus: "CG-DRAFT", group: "wicg" })
      );
      expect(doc.querySelector("meta[name='cg-spec-type']")).toBeNull();
      expect(doc.documentElement.dataset.cgMetadata).toBeUndefined();
    });

    it("exports the identity", async () => {
      const doc = await exportedDoc(await makeRSDoc(cgOps()));
      expect(doc.querySelector("meta[name='cg-spec-type']").content).toBe(
        "living"
      );
      expect(doc.querySelector("meta[name='cg-spec-shortname']").content).toBe(
        "scheduling-apis"
      );
    });

    it("exports the state cg-metadata.js starts from, not the one it reached", async () => {
      // cg-metadata.js runs in the generator's browser too, and sets this to
      // say how its own fetch went. Standing in for it here rather than
      // waiting on the real script: whatever state the live document is in at
      // save time, the published file starts from "static", or it ships a
      // currency claim no reader's browser ever made.
      const live = await makeRSDoc(cgOps());
      live.documentElement.dataset.cgMetadata = "fresh";
      const doc = await exportedDoc(live);
      expect(doc.documentElement.dataset.cgMetadata).toBe("static");
    });

    it("exports the regions empty, keeping their noscript fallback", async () => {
      const live = await makeRSDoc(cgOps());
      const region = live.querySelector('[data-cg-region="usage-guidance"]');
      region.append(live.createElement("table"), "as of the last fetch");
      const doc = await exportedDoc(live);
      const saved = doc.querySelector('[data-cg-region="usage-guidance"]');
      expect([...saved.childNodes].map(node => node.nodeName)).toEqual([
        "NOSCRIPT",
      ]);
    });
  });

  describe("cgMaturity", () => {
    for (const cgMaturity of ["draft", "transferred", "unmaintained"]) {
      it(`accepts "${cgMaturity}"`, async () => {
        // "transferred" additionally requires an organization; see below.
        const doc = await makeRSDoc(
          cgOps({ cgMaturity, transferredTo: "WHATWG" })
        );
        expect(doc.querySelector("meta[name='cg-spec-maturity']").content).toBe(
          cgMaturity
        );
        expect(defaultErrors(doc)).toHaveSize(0);
      });
    }

    it("errors and falls back to draft on an unsupported value", async () => {
      const doc = await makeRSDoc(cgOps({ cgMaturity: "nonsense" }));
      const errors = defaultErrors(doc);
      expect(errors).toHaveSize(1);
      expect(errors[0].message).toContain("cgMaturity");
      expect(doc.querySelector("meta[name='cg-spec-maturity']").content).toBe(
        "draft"
      );
    });

    it("is silently irrelevant to a document that is not one of the two", async () => {
      const ops = makeStandardOps({
        specStatus: "CG-DRAFT",
        group: "wicg",
        cgMaturity: "transferred",
      });
      const doc = await makeRSDoc(ops);
      expect(defaultErrors(doc)).toHaveSize(0);
      expect(doc.respec.warnings).toHaveSize(0);
      expect(doc.querySelector("meta[name='cg-spec-maturity']")).toBeNull();
    });
  });

  describe("assets", () => {
    it("loads the cg-spec-assets style sheets and scripts", async () => {
      const doc = await makeRSDoc(cgOps());
      for (const path of STYLES) {
        expect(doc.querySelector(sheet(path)))
          .withContext(path)
          .toBeTruthy();
      }
      for (const path of SCRIPTS) {
        expect(doc.querySelector(`script[src="${BASE}${path}"]`))
          .withContext(path)
          .toBeTruthy();
      }
    });

    it("defers cg-metadata.js, which reads the finished document", async () => {
      const doc = await makeRSDoc(cgOps());
      const script = doc.querySelector(
        `script[src="${BASE}js/cg-metadata.js"]`
      );
      expect(script.hasAttribute("defer")).toBeTrue();
    });

    it("gives the dark sheet the class and media dark.js needs", async () => {
      // dark.js takes the media list over once it runs, so the assertion that
      // matters is on the exported document: published with dark.js's own
      // "all" / "not all", a reader without scripting gets either an
      // unconditional dark page or no dark palette at all.
      const doc = await exportedDoc(await makeRSDoc(cgOps()));
      const dark = doc.querySelector(sheet("css/dark.css"));
      expect(dark.classList).toContain("dark-mode");
      expect(dark.media).toBe("(prefers-color-scheme: dark)");
    });

    it("keeps the three sheets adjacent and in order, on export", async () => {
      // The order is the assertion: all three set the same `:root` custom
      // properties at equal specificity, so the last one loaded wins.
      const doc = await exportedDoc(await makeRSDoc(cgOps()));
      const [base, cgSpec, dark] = STYLES.map(path =>
        doc.querySelector(sheet(path))
      );
      expect(base.nextElementSibling).toBe(cgSpec);
      expect(cgSpec.nextElementSibling).toBe(dark);
      expect(dark.nextElementSibling).toBeNull();
    });

    describe("darkMode: false", () => {
      const MEDIA_DARK = /@media\s*\([^)]*prefers-color-scheme\s*:\s*dark/;
      const noDarkOps = () => cgOps({ darkMode: false });

      it("drops the dark sheet and dark.js", async () => {
        const doc = await makeRSDoc(noDarkOps());
        expect(
          doc.querySelector(`link[href="${BASE}css/dark.css"]`)
        ).toBeNull();
        expect(doc.querySelector(`script[src="${BASE}js/dark.js"]`)).toBeNull();
      });

      it("keeps the rest of the CG assets", async () => {
        const doc = await makeRSDoc(noDarkOps());
        for (const path of ["css/base.css", "css/cg-spec.css"]) {
          expect(doc.querySelector(sheet(path)))
            .withContext(path)
            .toBeTruthy();
        }
        for (const path of ["js/cg-fixup.js", "js/cg-metadata.js"]) {
          expect(doc.querySelector(`script[src="${BASE}${path}"]`))
            .withContext(path)
            .toBeTruthy();
        }
      });

      it("strips the dark rules from ReSpec's own styles", async () => {
        const doc = await makeRSDoc(noDarkOps());
        const headStyleText = [...doc.querySelectorAll("head style")]
          .map(style => style.textContent)
          .join("");
        expect(headStyleText).not.toMatch(MEDIA_DARK);
        expect(
          doc.getElementById("respec-mainstyle").textContent.length
        ).toBeGreaterThan(0);
      });
    });

    it("drops every W3C TR style sheet, hint and script", async () => {
      const doc = await makeRSDoc(cgOps());
      // Unfiltered by `rel` on purpose, so preload hints fail this too.
      expect(
        doc.querySelector(`link[href^="https://www.w3.org/StyleSheets/TR/"]`)
      ).toBeNull();
      expect(
        doc.querySelector(`script[src^="https://www.w3.org/scripts/TR/"]`)
      ).toBeNull();
      // cg-spec-assets' dark.js drives the theme from localStorage and matchMedia,
      // so this tag would be markup nothing reads.
      expect(doc.querySelector("meta[name='color-scheme']")).toBeNull();
    });
  });

  describe("the header box", () => {
    it("has a variant for every redesign status", () => {
      // Adding a status without adding it here would leave its header box
      // entirely uncovered.
      const covered = [...new Set(VARIANTS.map(v => v.config.specStatus))];
      expect(covered.sort()).toEqual([...cgRedesignStatus].sort());
    });

    for (const variant of VARIANTS) {
      describe(variant.label, () => {
        /** @type {Document} */
        let doc;
        beforeAll(async () => {
          doc = await makeRSDoc(cgOps(variant.config));
        });

        it("uses the redesigned header box, not the old CG one", () => {
          const head = doc.querySelector(".box.box--head");
          expect(head).toBeTruthy();
          expect(head.querySelector("h1#title")).toBeTruthy();
          // The old template's giveaway: a bare `<dl>` of version URLs.
          expect(doc.querySelector(".head")).toBeNull();
        });

        it("leaves exactly the containers this kind of document may show", () => {
          // A container the script must not fill is one the generator must
          // not emit: the type gate in cg-metadata.js is the backstop, not
          // the mechanism.
          expect(regionsOf(doc)).toEqual(variant.regions);
        });

        it("gives every container a noscript fallback", () => {
          for (const container of doc.querySelectorAll("[data-cg-region]")) {
            expect(container.querySelector("noscript"))
              .withContext(container.dataset.cgRegion)
              .toBeTruthy();
          }
        });

        it(`renders the ${variant.notice} notice`, () => {
          const box = doc.querySelector(`.box--head .${variant.notice}`);
          expect(box).toBeTruthy();
          expect(box.querySelector("h2")).toBeTruthy();
          // cg-spec-assets' cg-fixup.js links a transferred spec's banner to
          // `#top-status-block`, so every notice that can be linked to carries
          // the id. The unmaintained warning is not linked to and has none.
          expect(box.id).toBe(
            variant.notice === "box--warning" ? "" : "top-status-block"
          );
        });

        it("says the specification is not endorsed by W3C", () => {
          const box = doc.querySelector(`.box--head .${variant.notice}`);
          expect(box.textContent.replace(/\s+/g, " ")).toContain(
            variant.endorsement
          );
        });

        it(
          variant.tag
            ? `tags the title "${variant.tag}"`
            : "does not tag the title with a maturity stage",
          () => {
            const tag = doc.querySelector("h1#title .link--button--tag");
            if (!variant.tag) {
              expect(tag).toBeNull();
              return;
            }
            expect(tag.textContent.trim()).toBe(variant.tag);
            // The chevron is part of the control, and textContent would eat
            // it if anything ever tried to rewrite the label.
            expect(tag.querySelector("svg.icon")).toBeTruthy();
          }
        );

        it(`publishes under the ${variant.agreement}`, () => {
          const copyright = doc.querySelector(".box--head .copyright");
          expect(copyright.textContent).toContain(variant.agreement);
        });

        it(
          variant.getInvolved
            ? "invites the reader to get involved"
            : "does not invite the reader to get involved",
          () => {
            const section = doc.getElementById("cg-get-involved");
            expect(Boolean(section)).toBe(variant.getInvolved);
          }
        );

        it("adds nothing of its own to the Status of This Document", () => {
          const sotd = doc.getElementById("sotd");
          // The header box and "Get involved" say all of this, where a reader
          // looks for it. Repeating it here is two wordings to keep in step.
          for (const phrase of [
            "not a W3C Standard",
            "not (yet) ready",
            "Contributor License Agreement",
            "beta-test",
          ]) {
            expect(sotd.textContent).withContext(phrase).not.toContain(phrase);
          }
          expect(sotd.querySelector('a[href="#usage-guidance"]')).toBeNull();
          expect(sotd.querySelector('a[href="#cg-get-involved"]')).toBeNull();
          // Exactly what the editors wrote, and nothing else:
          // makeDefaultBody's sotd is a single paragraph reading "foo".
          expect(sotd.querySelectorAll("p")).toHaveSize(1);
          expect(sotd.textContent).toContain("foo");
        });

        it("names the incubating group, and is not a W3C publication", () => {
          const head = doc.querySelector(".box--head");
          expect(head.textContent).toContain("Incubation by:");
          expect(doc.querySelector("img[alt='W3C']")).toBeNull();
          // The maturity tag is appended to the same h1 the copyright is
          // built from, so a clone taken too late would read "the Foo Draft
          // Specification".
          const copyright = doc.querySelector(".box--head .copyright");
          expect(copyright.textContent).not.toContain(`${variant.tag} Spec`);
        });

        it("reports nothing", () => {
          expect(defaultErrors(doc)).toHaveSize(0);
          expect(headerErrors(doc)).toHaveSize(0);
          expect(cgIdentityErrors(doc)).toHaveSize(0);
        });
      });
    }
  });

  describe("an empty Status of This Document", () => {
    it("is left empty, with only its heading", async () => {
      const ops = cgOps();
      ops.body = "<section id='sotd'></section><section id='toc'></section>";
      const doc = await makeRSDoc(ops);
      const sotd = doc.getElementById("sotd");
      expect(sotd.querySelectorAll("p")).toHaveSize(0);
      expect(sotd.querySelector("h2").textContent).toContain(
        "Status of This Document"
      );
    });
  });

  describe("the foot sections", () => {
    it("lists them in the table of contents, unnumbered", async () => {
      const doc = await makeRSDoc(cgOps({ cgMaturity: "draft" }));
      for (const id of ["cg-get-involved", "usage-guidance"]) {
        const link = doc.querySelector(`#toc a[href="#${id}"]`);
        expect(link).withContext(id).toBeTruthy();
        // Boilerplate, not part of the spec's own sequence of sections.
        expect(link.querySelector(".secno")).withContext(id).toBeNull();
      }
    });

    it("leaves the usage guidance to the table of contents", async () => {
      const doc = await makeRSDoc(cgOps({ cgMaturity: "draft" }));
      // The header box used to link to it. The link went so that the box stays
      // short; the section itself is still there, and still in the TOC.
      // Scoped to the box--information-alt rather than the whole header box:
      // the usage guidance section is itself a `.box--head`, and core/structure
      // gives its heading a self-link to the very same fragment.
      expect(
        doc.querySelector('.box--information-alt a[href="#usage-guidance"]')
      ).toBeNull();
      expect(doc.getElementById("usage-guidance")).toBeTruthy();
    });

    it("repeats the snapshot notice as the usage guidance of a snapshot", async () => {
      // A snapshot is archival: there is no collected guidance to show, so the
      // section says what the document is and sends the reader to the one that
      // does carry current guidance.
      const doc = await makeRSDoc(
        cgOps({ specStatus: "CG-SNAPSHOT", publishDate: "2025-05-30" })
      );
      const box = footNotice(doc, "box--information");
      expect(box.querySelector("h3").textContent).toContain(
        "This is a snapshot"
      );
      const text = norm(box);
      expect(text).toContain(
        "This document instance is archival and is not intended to change."
      );
      expect(text).toContain("It was published on 30 May 2025.");
      expect(
        box.querySelector(
          `a[href="${INCUBATION}specs/scheduling-apis-20250530/"]`
        )
      ).toBeTruthy();
      expect(text).toContain(
        "Updated usage guidance is in the latest version."
      );
      // The address of that latest version is status data, so it is a region
      // rather than something the generator claims to know.
      const region = box.querySelector('[data-cg-region="living-spec"]');
      expect(region.localName).toBe("li");
      expect(region.querySelector("noscript")).toBeTruthy();
      expect(
        box.querySelector("time.dt-updated").getAttribute("datetime")
      ).toBe("2025-05-30");
    });

    it("repeats the transferred notice as the usage guidance", async () => {
      const doc = await makeRSDoc(
        cgOps({ cgMaturity: "transferred", transferredTo: "WHATWG" })
      );
      const box = footNotice(doc, "box--information");
      expect(box.querySelector("h3").textContent).toContain(
        "This specification has been transferred"
      );
      const text = norm(box);
      expect(text).toContain(
        "Rather than use or reference this specification, please consult the guidance of the organization to which the specification has been transferred."
      );
      expect(text).toContain(
        "WHATWG has taken up the work for standardization"
      );
      expect(box.querySelector("[data-cg-region]")).toBeNull();
    });

    it("repeats the unmaintained notice as the usage guidance", async () => {
      const doc = await makeRSDoc(cgOps({ cgMaturity: "unmaintained" }));
      // A warning box, as at the head: the same state, said the same way.
      const box = footNotice(doc, "box--warning");
      expect(box.querySelector("h3").textContent).toContain(
        "This specification is no longer in development and is unmaintained"
      );
      const text = norm(box);
      expect(text).toContain("Do not use or reference.");
      expect(text).toContain(
        "If these circumstances change in the future, we will review our guidance."
      );
    });

    for (const { label, config, notice } of [
      {
        label: "a snapshot",
        config: { specStatus: "CG-SNAPSHOT" },
        notice: "box--information",
      },
      {
        label: "a transferred specification",
        config: { cgMaturity: "transferred", transferredTo: "WHATWG" },
        notice: "box--information",
      },
      {
        label: "an unmaintained specification",
        config: { cgMaturity: "unmaintained" },
        notice: "box--warning",
      },
    ]) {
      it(`says the endorsement sentence once, at the head, for ${label}`, async () => {
        // The foot repeats the notice so a reader who lands on the usage
        // guidance reads it there. Repeating "not endorsed by W3C" with it
        // would say it twice in one document.
        const doc = await makeRSDoc(cgOps(config));
        const box = footNotice(doc, notice);
        expect(norm(box)).not.toContain("endorsed by W3C");
        expect(norm(doc.querySelector(`.box--head > .${notice}`))).toContain(
          "endorsed by W3C"
        );
      });
    }

    it("takes the join page from the group's own homepage", async () => {
      const doc = await makeRSDoc(cgOps());
      const join = doc.querySelector('#cg-join-group ~ dd a[href$="/join"]');
      expect(join.getAttribute("href")).toBe(
        "https://www.w3.org/community/wicg/join"
      );
    });

    it("takes the join page from a group given as a one-element array", async () => {
      const doc = await makeRSDoc(cgOps({ group: ["wicg"] }));
      const join = doc.querySelector('#cg-join-group ~ dd a[href$="/join"]');
      expect(join.getAttribute("href")).toBe(
        "https://www.w3.org/community/wicg/join"
      );
    });

    it("joins the first group of a joint publication, the one named above it", async () => {
      // w3c/headers rejects the publication, saying only the first group is
      // used. The join link says the same as the link above it rather than
      // naming a group the reader is then not offered.
      const doc = await makeRSDoc(cgOps({ group: ["wicg", "maps4html"] }));
      const joins = doc.querySelectorAll(
        '#cg-join-group ~ dd a[href$="/join"]'
      );
      expect(joins).toHaveSize(1);
      expect(joins[0].getAttribute("href")).toBe(
        "https://www.w3.org/community/wicg/join"
      );
    });

    it("gives the mailing list as a feedback channel of its own", async () => {
      // The redesigned SoTD says nothing about where to send comments, so this
      // section is the only place a configured list is named.
      const doc = await makeRSDoc(
        cgOps({ wgPublicList: "public-scheduling-apis" })
      );
      const dds = definitionsOf(doc, "cg-providing-feedback");
      expect(dds).toHaveSize(1);
      const [address, archives] = dds[0].querySelectorAll("a");
      expect(address.getAttribute("href")).toContain(
        "mailto:public-scheduling-apis@w3.org?subject="
      );
      expect(address.textContent).toBe("public-scheduling-apis@w3.org");
      expect(norm(dds[0].querySelector("kbd"))).toContain("[scheduling-apis]");
      expect(archives.getAttribute("href")).toBe(
        "https://lists.w3.org/Archives/Public/public-scheduling-apis"
      );
    });

    it("lists the repository and the mailing list when both are configured", async () => {
      const doc = await makeRSDoc(
        cgOps({
          github: "speced/respec",
          wgPublicList: "public-scheduling-apis",
        })
      );
      const dds = definitionsOf(doc, "cg-providing-feedback");
      expect(dds).toHaveSize(2);
      expect(norm(dds[0])).toBe("GitHub");
      expect(dds[1].querySelector("a").getAttribute("href")).toContain(
        "mailto:public-scheduling-apis@w3.org"
      );
    });

    it("links to Get involved from the header box of a draft", async () => {
      const doc = await makeRSDoc(cgOps({ cgMaturity: "draft" }));
      expect(
        doc.querySelector('.box--information-alt a[href="#cg-get-involved"]')
      ).toBeTruthy();
    });
  });

  describe("the snapshots index", () => {
    const snapshotsLink = doc =>
      [...doc.querySelectorAll(".box--head a")].filter(a =>
        a.textContent.includes("Snapshots of this specification")
      );

    it("derives the address from the short name", async () => {
      const doc = await makeRSDoc(cgOps());
      const [link] = snapshotsLink(doc);
      expect(link.getAttribute("href")).toBe(
        `${INCUBATION}specs/scheduling-apis/snapshots/`
      );
    });

    it("escapes a short name that would change the URL's shape", async () => {
      const doc = await makeRSDoc(cgOps({ shortName: "c#d" }));
      const [link] = snapshotsLink(doc);
      expect(link.getAttribute("href")).toBe(
        `${INCUBATION}specs/c%23d/snapshots/`
      );
    });

    it("drops the link when there is no index to point at", async () => {
      // w3c/cg-identity has already reported the missing short name; an `href=""`
      // would send the reader back to this document.
      const doc = await makeRSDoc(cgOps({ shortName: undefined }));
      expect(snapshotsLink(doc)).toHaveSize(0);
    });
  });

  describe("a snapshot's own identity", () => {
    const snapOps = (config = {}) =>
      cgOps({
        specStatus: "CG-SNAPSHOT",
        publishDate: "2025-05-30",
        ...config,
      });

    it("states when it was published, and where it lives", async () => {
      const doc = await makeRSDoc(snapOps());
      const notice = doc.querySelector(".box--head .box--information");
      const time = notice.querySelector("time.dt-updated");
      // Its own date and address are facts the generator knows; only the
      // living specification's are fetched.
      expect(time.getAttribute("datetime")).toBe("2025-05-30");
      expect(notice.textContent).toContain("30 May 2025");
    });

    it("derives the address from the short name and the publication date", async () => {
      const doc = await makeRSDoc(snapOps());
      const url = `${INCUBATION}specs/scheduling-apis-20250530/`;
      expect(doc.defaultView.respecConfig.thisVersion).toBe(url);
      const notice = doc.querySelector(".box--head .box--information");
      expect(notice.querySelector(`a[href="${url}"]`).textContent).toBe(url);
    });

    it("follows the publication date", async () => {
      const doc = await makeRSDoc(snapOps({ publishDate: "2026-01-02" }));
      expect(doc.defaultView.respecConfig.thisVersion).toBe(
        `${INCUBATION}specs/scheduling-apis-20260102/`
      );
    });

    it("lets an editor override it", async () => {
      const url = "https://example.com/snapshots/2025-05-30/";
      const doc = await makeRSDoc(snapOps({ thisVersion: url }));
      expect(doc.defaultView.respecConfig.thisVersion).toBe(url);
      const notice = doc.querySelector(".box--head .box--information");
      expect(notice.querySelector(`a[href="${url}"]`)).toBeTruthy();
    });

    it("is canonically the living specification it was taken from", async () => {
      const doc = await makeRSDoc(snapOps());
      const canonical = doc.querySelector("link[rel='canonical']");
      expect(canonical.getAttribute("href")).toBe(
        `${INCUBATION}specs/scheduling-apis/`
      );
    });

    it("omits the address line when there is no short name to derive it from", async () => {
      const doc = await makeRSDoc(snapOps({ shortName: undefined }));
      const notice = doc.querySelector(".box--head .box--information");
      expect(notice.textContent).not.toContain("The address of this snapshot");
    });
  });

  describe("transferredTo", () => {
    it("names and links the organization that took the work up", async () => {
      const doc = await makeRSDoc(
        cgOps({
          cgMaturity: "transferred",
          transferredTo: { name: "WHATWG", url: "https://whatwg.org/" },
        })
      );
      const notice = doc.querySelector(".box--head .box--information");
      const link = notice.querySelector('a[href="https://whatwg.org/"]');
      expect(link.textContent).toBe("WHATWG");
      expect(notice.textContent).toContain("has taken up the work");
    });

    it("accepts a plain name", async () => {
      const doc = await makeRSDoc(
        cgOps({ cgMaturity: "transferred", transferredTo: "WHATWG" })
      );
      const notice = doc.querySelector(".box--head .box--information");
      expect(notice.textContent).toContain("WHATWG has taken up the work");
      expect(defaultErrors(doc)).toHaveSize(0);
    });

    // Tests on transferred CG specs and its requirements
    const UNUSABLE = [
      ["it is missing", undefined],
      ["it is empty", ""],
      ["it is only whitespace", "   "],
      ["the object has no name", { url: "https://whatwg.org/" }],
      ["the object's name is empty", { name: "", url: "https://whatwg.org/" }],
    ];
    for (const [label, transferredTo] of UNUSABLE) {
      it(`errors when ${label}`, async () => {
        const doc = await makeRSDoc(
          cgOps({ cgMaturity: "transferred", transferredTo })
        );
        const errors = defaultErrors(doc);
        expect(errors).toHaveSize(1);
        expect(errors[0].message).toContain("transferredTo");

        const notice = doc.querySelector(".box--head .box--information");
        expect(notice.textContent).toContain(
          "Another organization has taken up the work"
        );
        expect(
          notice.querySelector('a[href="https://whatwg.org/"]')
        ).toBeNull();
      });
    }

    it("says nothing about it on a document that has not been transferred", async () => {
      const doc = await makeRSDoc(
        cgOps({ cgMaturity: "draft", transferredTo: undefined })
      );
      expect(defaultErrors(doc)).toHaveSize(0);
    });
  });

  describe("CG-DRAFT", () => {
    /** @type {Document} */
    let doc;
    beforeAll(async () => {
      doc = await makeRSDoc(
        makeStandardOps({ specStatus: "CG-DRAFT", group: "wicg" })
      );
    });

    it("still gets the old header, untouched", () => {
      expect(doc.querySelector(".head")).toBeTruthy();
      expect(doc.querySelector(".box--head")).toBeNull();
      expect(regionsOf(doc)).toEqual([]);
      expect(doc.getElementById("cg-get-involved")).toBeNull();
      expect(doc.getElementById("usage-guidance")).toBeNull();
      expect(headerErrors(doc)).toHaveSize(0);
    });

    it("still gets the W3C TR assets", () => {
      expect(
        doc.querySelector(
          `link[rel~="stylesheet"][href="https://www.w3.org/StyleSheets/TR/2021/cg-draft"]`
        )
      ).toBeTruthy();
      expect(doc.querySelector(`link[href^="${BASE}"]`)).toBeNull();
    });
  });
});
