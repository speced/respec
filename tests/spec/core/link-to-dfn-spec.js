"use strict";

import { flushIframes, makeRSDoc, makeStandardOps } from "../SpecHelper.js";

describe("Core — Link to definitions", () => {
  afterAll(flushIframes);

  it("removes non-alphanum chars from fragment components", async () => {
    const bodyText = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn data-dfn-for="Window">[[\\test]]</dfn>
          <a data-link-for="Window" id="testAnchor">[[\\test]]</a>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    const a = doc.getElementById("testAnchor");
    expect(a).toBeTruthy();
    expect(a.hash).toBe("#dfn-test");
    const decodedHash = decodeURIComponent(a.hash);
    expect(doc.getElementById(decodedHash.slice(1))).toBeTruthy();
  });

  it("links to IDL definitions and wraps in code if needed", async () => {
    const bodyText = `
      <section data-link-for="Request">
        <h2><dfn>Request</dfn> interface</h2>
        <pre class="idl">
          [Exposed=Window]
          interface Request {
            Request clone();
          };
        </pre>
        <p id="codeWrap">A <a>Request</a> object has a <dfn>clone</dfn> method.</p>
        <p id="codeWrapMethod"><a>clone</a>, <a>clone()</a>, <a>Request.clone</a>, and <a>Request.clone()</a> are all same.</p>
        <p id="noCodeWrap">An instance of <a data-lt="Request">the request interface</a>.</p>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    const hasCode = doc.body.querySelector("#codeWrap a");
    expect(hasCode).toBeTruthy();
    expect(hasCode.firstElementChild.localName).toBe("code");
    expect(hasCode.textContent).toBe("Request");
    const codeWrapMethods = doc.body.querySelectorAll("#codeWrapMethod a code");
    expect(codeWrapMethods).toHaveSize(4);
    const noCodeWrap = doc.body.querySelector("#noCodeWrap a");
    expect(noCodeWrap).toBeTruthy();
    expect(noCodeWrap.getAttribute("href")).toBe("#dom-request");
    expect(noCodeWrap.querySelector("code")).toBeFalsy();
    expect(noCodeWrap.textContent).toBe("the request interface");
  });

  it("checks for duplicate definitions", async () => {
    const bodyText = `
      <section>
        <h2>Test Section</h2>
        <dfn>Test1</dfn>
        <dfn id="duplicate-definition">Test1</dfn>
        <dfn>Test1</dfn>
        <dfn title="test1">Test1</dfn>
        <dfn data-dfn-type="dfn">Test1</dfn>

        <div id="type-idl">
          <dfn data-dfn-type="idl">Test1</dfn>
          <dfn data-dfn-type="idl">Test1</dfn>
        </div>

        <div id="type-idl-for-test">
          <dfn data-dfn-type="idl" data-dfn-for="Test">Test1</dfn>
          <dfn data-dfn-type="idl" data-dfn-for="Test">Test1</dfn>
        </div>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    const dfnList = doc.body.querySelectorAll("dfn");

    const dfn1 = dfnList[1];
    expect(dfn1).toBeTruthy();
    expect(dfn1.classList).toContain("respec-offending-element");
    expect(dfn1.id).toBe("duplicate-definition");

    const dfn2 = dfnList[2];
    expect(dfn2).toBeTruthy();
    expect(dfn2.classList).toContain("respec-offending-element");
    expect(dfn2.id).toBeDefined();

    const dfn3 = dfnList[3];
    expect(dfn3).toBeTruthy();
    expect(dfn3.classList).toContain("respec-offending-element");
    expect(dfn3.title).toBe("test1");

    const dfn4 = dfnList[4];
    expect(dfn4.classList).toContain("respec-offending-element");

    const [idlGood, idlDup] = doc.querySelectorAll("#type-idl dfn");
    expect(idlGood.classList).not.toContain("respec-offending-element");
    expect(idlDup.classList).toContain("respec-offending-element");

    const [forGood, forDup] = doc.querySelectorAll("#type-idl-for-test dfn");
    expect(forGood.classList).not.toContain("respec-offending-element");
    expect(forDup.classList).toContain("respec-offending-element");
  });

  it("has data-dfn-for if it's included", async () => {
    const bodyText = `
      <section>
        <h2>Test Section</h2>
        <dfn data-dfn-for="Foo">Test1</dfn>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    const [dfn] = doc.getElementsByTagName("dfn");
    expect(dfn.dataset.dfnFor).toBe("Foo");
  });

  it("recognizes data-dfn-for with multiple targets and accepts matching micro-syntax links", async () => {
    const bodyText = `
      <section>
        <h2>Test Section</h2>
        <p>There are 2 elements: <dfn class="element">foo</dfn> and <dfn class="element">bar</dfn></p>
        <p>They both accept a <dfn class="element-attr" id=baz data-dfn-for="foo,bar">baz</dfn> attribute.</p>
        <p id="dfn-link">[^ foo/baz ^] takes integer values.</p>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    const attrLink = doc.querySelector("#dfn-link a");
    expect(attrLink.dataset.linkType).toBe("element-attr");
    expect(attrLink.hash).toBe("#baz");
  });

  it("uses data-dfn-type in linking", async () => {
    const body = `
      <section>
        <dfn id="dfn-card" data-dfn-type="dfn">Card</dfn> is a concept.
        <dfn id="idl-card" data-dfn-type="idl">Card</dfn> is an IDL interface.
        <div id="dfn-links">
          [= Card =] <a>Card</a> <a data-link-type="dfn">card</a>
        </div>
        <div id="idl-links">{{ Card }} <a data-link-type="idl">Card</a></div>
      </section>
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    const conceptLinks = doc.querySelectorAll("#dfn-links a");
    expect([...conceptLinks].map(a => a.hash)).toEqual(
      Array(3).fill("#dfn-card")
    );

    const idlLinks = doc.querySelectorAll("#idl-links a");
    expect([...idlLinks].map(a => a.hash)).toEqual(Array(2).fill("#idl-card"));
  });

  it("recognizes inline links to abstract-op definitions", async () => {
    const body = `
      <section>
        theeee <dfn id="dfn-algo" class="abstract-op">make-me-a-sandwich algorithm</dfn> is an algorithm.
        <div id="dfn-links">
          When hungry, use the [= make-me-a-sandwich algorithm =]; the <a data-link-type="abstract-op">make-me-a-sandwich algorithm</a> is less useful when thirsty
        </div>
      </section>
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    const conceptLinks = doc.querySelectorAll("#dfn-links a");
    expect([...conceptLinks].map(a => a.hash)).toEqual(
      Array(2).fill("#dfn-algo")
    );
  });

  it("treats internal slots as idl", async () => {
    const body = `
      <section id="test">
        <dfn data-dfn-for="MyEvent">[[\\aSlot]]</dfn>
        <dfn data-dfn-for="MyEvent">[[\\an internal slot]](foo, bar)</dfn>
        <dfn>MyEvent</dfn>
        <p id="link-slots">
          <span>{{ MyEvent/[[aSlot]] }}</span>
          <span>{{ MyEvent/[[an internal slot]](foo, bar) }}</span>
        </p>
      </section>
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    const [dfn1, dfn2] = doc.querySelectorAll("#test dfn");
    const [link1, link2] = doc.querySelectorAll("#link-slots a");
    expect(link1.hash).toBe(`#${dfn1.id}`);
    expect(link2.hash).toBe(`#${dfn2.id}`);
  });

  it("supports internal slot being a method with no args", async () => {
    const body = `
      <section>
        <dfn id="method" data-dfn-for="MyEvent">
          [[\\an internal_slot]]()
        </dfn>
        <dfn>MyEvent</dfn>
        <p id="link-slots">
          <span>{{ MyEvent/[[an internal_slot]]() }}</span>
        </p>
      </section>
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    const dfn = doc.querySelector("#method");
    const links = doc.querySelectorAll("#link-slots a");
    expect(links[0].hash).toBe(`#${dfn.id}`);
    const vars = document.querySelectorAll("#link-slots var");
    expect(vars).toHaveSize(0);
  });

  it("supports internal slot being a method with arguments", async () => {
    const body = `
      <section>
        <dfn id="method" data-dfn-for="MyEvent">
          [[\\an internal_slot]](foo, bar)
        </dfn>
        <dfn>MyEvent</dfn>
        <p id="link-slots">
          <span>{{ MyEvent/[[an internal_slot]](foo, bar) }}</span>
        </p>
      </section>
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    const dfn = doc.querySelector("#method");
    const links = doc.querySelectorAll("#link-slots a");
    expect(links[0].hash).toBe(`#${dfn.id}`);
    const vars = doc.querySelectorAll("#link-slots var");
    expect(vars).toHaveSize(2);
    const [foo, bar] = vars;
    expect(foo.textContent).toBe("foo");
    expect(bar.textContent).toBe("bar");
  });

  it("has empty data-dfn-for on top level things", async () => {
    const bodyText = `
      <section data-dfn-for="HyperStar" data-link-for="HyperStar">
        <pre class="idl">
          [Exposed=Window]
          interface HyperStar {
            constructor();
            attribute DOMString attr;
            undefined meth();
          };
          enum Planet {
            "tiny",
            "massive"
          };
        </pre>
        <div id="test">
          <p><dfn>HyperStar</dfn></p>
          <p><dfn>attr</dfn></p>
          <p><dfn>meth()</dfn></p>
          <p><dfn>Planet</dfn></p>
          <p data-dfn-for="Planet"><dfn>tiny</dfn></p>
        </div>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);

    const [dfnInterface, dfnAttr, dfnMethod, dfnEnum, dfnEnumValue] =
      doc.querySelectorAll("#test dfn");
    expect(dfnInterface.dataset.dfnFor).toBe("");
    expect(dfnAttr.dataset.dfnFor).toBe("HyperStar");
    expect(dfnMethod.dataset.dfnFor).toBe("HyperStar");
    expect(dfnEnum.dataset.dfnFor).toBe("");
    expect(dfnEnumValue.dataset.dfnFor).toBe("Planet");
  });

  it("links local dfn with external forContext", async () => {
    const body = `
      <div id="test">
        <dfn id="vis-state">Visibility State</dfn> and
        <dfn id="vis-state-hidden" data-dfn-for="visibility state">hidden</dfn>
        are defined entirely locally. [= Visibility state =] [= visibility
        state/hidden =].
        <dfn id="document-hidden" data-dfn-for="Document">hidden</dfn> is
        defined here, but Document is external. [= Document/hidden =]
      </div>
    `;
    const config = { xref: ["DOM"] };
    const ops = makeStandardOps(config, body);
    const doc = await makeRSDoc(ops);

    const [visibilityState, visibilityStateHidden, documentHidden] =
      doc.querySelectorAll("#test a");

    expect(visibilityState.hash).toBe("#vis-state");
    expect(visibilityStateHidden.hash).toBe("#vis-state-hidden");

    expect(documentHidden.hash).toBe("#document-hidden");
    expect(documentHidden.classList).not.toContain("respec-offending-element");
  });

  it("should get ID from the first match", async () => {
    const bodyText = `
      <section>
        <h2>Test Section</h2>
        <dfn data-lt="Test2">Test1</dfn>
        <a>Test2</a>
        <a>Test1</a>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    const [dfn] = doc.getElementsByTagName("dfn");
    expect(dfn.id).toBe("dfn-test2");
  });

  it("prefers data-lt over text content", async () => {
    const bodyText = `
      <section>
        <h2>Test Section</h2>
        <pre class="idl">
          interface Presentation {};
        </pre>
        <dfn>Foo</dfn>
        <dfn>Bar</dfn>
        <a id="testFoo" data-lt="Foo">Presentation</a>
        <a id="testBar" data-lt="Bar">Foo</a>
      </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    const testFoo = doc.getElementById("testFoo");
    const testBar = doc.getElementById("testBar");
    expect(testFoo.hash).toBe("#dfn-foo");
    expect(testBar.hash).toBe("#dfn-bar");
  });

  it("links conceptual definitions case insensitively", async () => {
    const bodyText = `
    <section>
      <h2>Test Section</h2>
      <p><dfn>Test String</dfn>
      <p id="links"><a>test string</a> <a>test STRING</a> <a>TesT string</a>
    </section>`;
    const ops = makeStandardOps(null, bodyText);
    const doc = await makeRSDoc(ops);
    expect(
      doc.querySelectorAll("#links a[href='#dfn-test-string']")
    ).toHaveSize(3);
  });

  it("links to external spec with current spec as prefix", async () => {
    const body = `
      <a id="test" data-cite="tomato-sauce#is-red">PASS</a>
    `;
    const conf = {
      shortName: "tomato",
      localBiblio: {
        "tomato-sauce": {
          title: "A spec to ketchup",
          href: "https://example.com",
        },
      },
    };
    const ops = makeStandardOps(conf, body);
    const doc = await makeRSDoc(ops);

    const testLink = doc.getElementById("test");
    expect(testLink.classList).not.toContain("respec-offending-element");
    expect(testLink.href).toBe("https://example.com/#is-red");
  });

  it("doesn't nest code elements when linking to a IDL definition", async () => {
    const body = `
    <section>
      <h2 id="header">
        Some {{MediaDevices}}
      </h2>
      <pre class="idl">
        [Exposed=Window]
        interface MediaDevices {};
      </pre>
    </section>
    `;
    const ops = makeStandardOps({}, body);
    const doc = await makeRSDoc(ops);

    const codeElem = doc.querySelector("#header a > code");

    expect(codeElem.textContent).toEqual("MediaDevices");
    expect(codeElem.querySelector("code")).toBeNull();
  });

  it("wraps links in code when dfn has only a code child and whitespace", async () => {
    const bodyText = `
      <section>
        <h2>Test Section</h2>
        <p><dfn>
          <code>myTerm</code>
        </dfn></p>
        <p id="whitespace"><a>myTerm</a></p>
        <p><dfn>\`thing\`</dfn></p>
        <p id="backtick">[=thing=]</p>
        <p><dfn>some \`Coded\` thing</dfn></p>
        <p id="mixed">[=some Coded thing=]</p>
        <p><dfn><code>two</code><b></b></dfn></p>
        <p id="sibling">[=two=]</p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, bodyText));
    expect(doc.querySelector("#whitespace a > code")?.textContent).toBe(
      "myTerm"
    );
    expect(doc.querySelector("#backtick a > code")?.textContent).toBe("thing");
    const dfns = doc.querySelectorAll("dfn");
    const mixedLink = doc.querySelector("#mixed a");
    expect(mixedLink.getAttribute("href")).toBe(`#${dfns[2].id}`);
    expect(mixedLink.querySelector("code")).toBeNull();
    const siblingLink = doc.querySelector("#sibling a");
    expect(siblingLink.getAttribute("href")).toBe(`#${dfns[3].id}`);
    expect(siblingLink.querySelector("code")).toBeNull();
  });

  it("does not nest code when the link already contains code", async () => {
    const bodyText = `
      <section>
        <h2>Test Section</h2>
        <p><dfn>\`already\`</dfn></p>
        <p id="coded">[=\`already\`=]</p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, bodyText));
    const link = doc.querySelector("#coded a");
    expect(link.querySelectorAll("code")).toHaveSize(1);
    expect(link.querySelector("code code")).toBeNull();
    expect(link.querySelector("code").textContent).toBe("already");
  });

  it("does not corrupt data-cite values when shortName is missing", async () => {
    const body = `
      <section>
        <h2>Test</h2>
        <p><dfn data-cite="HTML#concept-document">Document</dfn></p>
      </section>
    `;
    // Explicitly omit shortName to reproduce the __SPEC__HTML corruption.
    // An empty shortName caused the regex to become degenerate and corrupt
    // all data-cite values (e.g., "HTML" → "__SPEC__HTML").
    const ops = makeStandardOps({ shortName: undefined }, body);
    const doc = await makeRSDoc(ops);
    // Check there is no element with __SPEC__ in its data-cite
    const corrupt = doc.querySelector("[data-cite*='__SPEC__']");
    expect(corrupt).toBeNull();
  });

  it("resolves scoped link using data-lt with slash notation", async () => {
    const body = `
      <section>
        <p>
          <dfn id="dfn-src" data-lt="script/src" data-dfn-type="element-attr">
            The src IDL attribute
          </dfn>
        </p>
        <p id="link-test">[^ script/src ^]</p>
      </section>
    `;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);

    const a = doc.querySelector("#link-test a");
    expect(a).toBeTruthy();
    expect(a.hash).toBe("#dfn-src");
    expect(a.classList).toContain("internalDFN");
    expect(a.classList).not.toContain("respec-offending-element");
  });

  it("keeps a data-lt slash link when a plain dfn with the short title comes later", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-lt="fakeel/fakeattr" data-dfn-type="element-attr">The fakeattr attribute</dfn></p>
        <p><dfn id="d2" data-dfn-type="element-attr">fakeattr</dfn></p>
        <p id="link-test">[^ fakeel/fakeattr ^]</p>
        <p id="plain-test"><a data-link-type="element-attr">fakeattr</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
    expect(doc.querySelector("#plain-test a").hash).toBe("#d2");
  });

  it("links an anchor with data-lt slash notation to a scoped dfn", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-dfn-for="script" data-dfn-type="element-attr">src</dfn></p>
        <p id="link-test"><a data-lt="script/src">src</a></p>
        <p id="text-test"><a>script/src</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
    expect(doc.querySelector("#text-test a").hash).toBe("#d1");
  });

  it("prefers a literal slash dfn over the scoped split of an anchor title", async () => {
    const body = `
      <section>
        <p><dfn id="lit">script/src</dfn></p>
        <p><dfn id="d1" data-dfn-for="script" data-dfn-type="element-attr">src</dfn></p>
        <p id="link-test"><a data-lt="script/src">src</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#lit");
  });

  it("keeps a data-lt slash definition when a scoped generic dfn exists", async () => {
    for (const order of ["generic first", "generic last"]) {
      const generic = `<p><dfn id="g" data-dfn-for="script">src</dfn></p>`;
      const attr = `<p><dfn id="d1" data-lt="script/src" data-dfn-type="element-attr">The src</dfn></p>`;
      const body = `
        <section>
          ${order === "generic first" ? generic + attr : attr + generic}
          <p id="link-test">[^ script/src ^]</p>
        </section>
      `;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      expect(doc.querySelector("#link-test a").hash)
        .withContext(order)
        .toBe("#d1");
    }
  });

  it("resolves a mixed-case slash scope through data-link-for", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-lt="Foo/bar" data-dfn-type="element-attr">The bar attribute</dfn></p>
        <p id="link-test" data-link-for="Foo"><a data-link-type="element-attr">bar</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("reaches the scoped dfn when a literal slash dfn has another type", async () => {
    const body = `
      <section>
        <p><dfn id="lit" data-dfn-type="element">script/src</dfn></p>
        <p><dfn id="d1" data-dfn-for="script" data-dfn-type="element-attr">src</dfn></p>
        <p id="link-test"><a data-lt="script/src" data-link-type="element-attr">src</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("keeps data-lt ahead of display text for a scoped slash link", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-dfn-for="script" data-dfn-type="element-attr">src</dfn></p>
        <p><dfn id="fb">fallback</dfn></p>
        <p id="link-test"><a data-lt="script/src">fallback</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("does not let display text rescue a link whose data-lt title has another type", async () => {
    const body = `
      <section>
        <p><dfn id="la" data-dfn-type="attribute">open</dfn></p>
        <p><dfn id="lc">opening</dfn></p>
        <p id="link-test"><a data-lt="open" data-link-type="method">opening</a></p>
        <p id="slash-test"><a data-lt="a/b" data-link-type="method">opening</a></p>
        <p><dfn id="lit" data-dfn-type="element">a/b</dfn></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").getAttribute("href")).not.toBe(
      "#lc"
    );
    expect(doc.querySelector("#slash-test a").getAttribute("href")).not.toBe(
      "#lc"
    );
  });

  it("links an untyped scoped slash anchor to a plain scoped dfn before display text", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-dfn-for="script">src</dfn></p>
        <p><dfn id="fb">fallback</dfn></p>
        <p id="link-test"><a data-lt="script/src">fallback</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("does not register a slash scope spelling from a scoped dfn on an unscoped one", async () => {
    const body = `
      <section>
        <p><dfn id="u" data-lt="foo/bar" data-dfn-type="element-attr">The u</dfn></p>
        <p><dfn id="s" data-lt="Foo/bar" data-dfn-for="Other" data-dfn-type="element-attr">The s</dfn></p>
        <p id="link-test"><a data-link-for="Foo" data-link-type="element-attr">bar</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").getAttribute("href")).not.toBe(
      "#u"
    );
  });

  it("still resolves a lowercase data-link-for to a mixed-case slash scope", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-lt="Foo/bar" data-dfn-type="element-attr">The bar</dfn></p>
        <p id="link-test"><a data-link-for="foo" data-link-type="element-attr">bar</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("skips a slash alias scope whose types do not fit a typed link", async () => {
    const body = `<section>
        <p><dfn id="d1" data-lt="Foo/bar" data-dfn-type="element-attr">bar attr</dfn><dfn id="d2" data-dfn-type="method">bar</dfn></p>
        <section data-link-for="Foo"><p id="t"><a data-link-type="method">bar</a></p></section></section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const href = doc.querySelector("#t a").getAttribute("href");
    expect(href).toBe("#d2");
  });

  it("skips a plain slash alias for an untyped scoped link", async () => {
    const body = `<section>
        <p><dfn id="d1" data-lt="Foo/bar">bar alias</dfn><dfn id="d2">bar</dfn></p>
        <section data-link-for="Foo"><p id="t"><a>bar</a></p></section></section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const href = doc.querySelector("#t a").getAttribute("href");
    expect(href).toBe("#d2");
  });

  it("resolves a typed link to a plain slash dfn through its scope", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-lt="script/src">The src attribute</dfn></p>
        <section data-link-for="script"><p id="link-test"><a data-link-type="element-attr">src</a></p></section>
        <p id="ref-test">[^ script/src ^]</p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
    expect(doc.querySelector("#ref-test a").hash).toBe("#d1");
  });

  it("keeps slash alias types apart per scope spelling", async () => {
    const body = `<section>
        <p><dfn id="d1" data-lt="Foo/bar" data-dfn-type="element-attr">attr</dfn><dfn id="d2" data-lt="FOO/bar" data-dfn-type="method">meth</dfn></p>
        <section data-link-for="Foo"><p id="t"><a data-link-type="method">bar</a></p></section></section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const href = doc.querySelector("#t a").getAttribute("href");
    expect(href).not.toBe("#d2");
  });

  it("resolves a data-local-lt slash scope", async () => {
    const body = `<section>
        <p><dfn id="d1" data-local-lt="Foo/bar" data-dfn-type="element-attr">The bar</dfn></p>
        <section data-link-for="Foo"><p id="t"><a data-link-type="element-attr">bar</a></p></section></section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const href = doc.querySelector("#t a").getAttribute("href");
    expect(href).toBe("#d1");
  });

  it("falls back to display text when the scoped slash dfn has another type", async () => {
    const body = `<section>
        <p><dfn id="d1" data-dfn-for="script" data-dfn-type="method">src</dfn><dfn id="fb" data-dfn-type="element-attr">fallback</dfn></p>
        <p id="t"><a data-lt="script/src" data-link-type="element-attr">fallback</a></p></section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const href = doc.querySelector("#t a").getAttribute("href");
    expect(href).toBe("#fb");
  });

  it("tries an unscoped literal slash dfn before the scoped split", async () => {
    const body = `
      <section>
        <p><dfn id="ls" data-dfn-for="Foo" data-dfn-type="method">script/src</dfn></p>
        <p><dfn id="lg" data-dfn-type="element-attr">script/src</dfn></p>
        <p><dfn id="d1" data-dfn-for="script" data-dfn-type="element-attr">src</dfn></p>
        <section data-link-for="Foo">
          <p id="link-test"><a data-lt="script/src" data-link-type="element-attr">src</a></p>
        </section>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#lg");
  });

  it("keeps the idl fallback of a slash scope spelling in either definition order", async () => {
    const attr = `<dfn id="d1" data-lt="Foo/bar" data-dfn-type="element-attr">attr</dfn>`;
    const method = `<dfn id="d2" data-lt="FOO/bar" data-dfn-type="method">meth</dfn>`;
    for (const [order, dfns] of [
      ["attr first", attr + method],
      ["method first", method + attr],
    ]) {
      for (const linkType of ["", ' data-link-type="idl"']) {
        for (const [scope, expected] of [
          ["Foo", "#d1"],
          ["FOO", "#d2"],
        ]) {
          const body = `
            <section>
              <p>${dfns}</p>
              <section data-link-for="${scope}"><p id="link-test"><a${linkType}>bar</a></p></section>
            </section>
          `;
          const doc = await makeRSDoc(makeStandardOps(null, body));
          expect(doc.querySelector("#link-test a").hash)
            .withContext(`${order}${linkType} ${scope}`)
            .toBe(expected);
        }
      }
    }
  });

  it("keeps a literal slash title that contains a dot ahead of a scoped split", async () => {
    const body = `
      <section>
        <p><dfn id="lit" data-dfn-type="element">package.opf/metadata</dfn></p>
        <p><dfn id="sc" data-dfn-for="opf" data-dfn-type="element">metadata</dfn></p>
        <p id="link-test"><a data-lt="package.opf/metadata" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#lit");
  });

  it("does not split a dot-split title into an unrelated scope", async () => {
    const body = `
      <section>
        <p><dfn id="sc" data-dfn-for="opf" data-dfn-type="element">metadata</dfn></p>
        <p id="link-test"><a data-lt="package.opf/metadata" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").getAttribute("href")).not.toBe(
      "#sc"
    );
  });

  it("keeps the first literal when a later title equals its dot-split suffix", async () => {
    for (const [titles, expected] of [
      ["package.opf/metadata|opf/metadata", "#lit"],
      ["opf/metadata|package.opf/metadata", "#sc"],
    ]) {
      const body = `
        <section>
          <p><dfn id="lit" data-dfn-type="element">package.opf/metadata</dfn></p>
          <p><dfn id="sc" data-dfn-for="opf" data-dfn-type="element">metadata</dfn></p>
          <p id="link-test"><a data-lt="${titles}" data-link-type="element">x</a></p>
        </section>
      `;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      expect(doc.querySelector("#link-test a").hash)
        .withContext(titles)
        .toBe(expected);
    }
  });

  it("tries a slash literal before its dot-derived scope", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-dfn-type="element">package/opf.metadata</dfn></p>
        <p><dfn id="d2" data-dfn-type="element">package/opf/metadata</dfn></p>
        <p id="link-test"><a data-lt="package/opf.metadata" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("lets a dot-derived target with the wrong type step aside for the slash scope", async () => {
    const body = `
      <section>
        <p><dfn id="wrong" data-dfn-for="package" data-dfn-type="method">opf/metadata</dfn></p>
        <p><dfn id="ok" data-dfn-for="package.opf" data-dfn-type="element">metadata</dfn></p>
        <p id="link-test"><a data-lt="package.opf/metadata" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#ok");
  });

  it("does not let a dot-derived wrong-type target block the next authored title", async () => {
    const body = `
      <section>
        <p><dfn id="wrong" data-dfn-for="package" data-dfn-type="method">opf/metadata</dfn></p>
        <p><dfn id="fb" data-dfn-type="element">fallback</dfn></p>
        <p id="link-test"><a data-lt="package.opf/metadata|fallback" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#fb");
  });

  it("keeps an earlier literal target ahead of a later dot-shaped title", async () => {
    const cases = [
      [
        `<dfn id="d1" data-dfn-for="a/b" data-dfn-type="element">c</dfn><dfn id="d2" data-dfn-for="a/b" data-dfn-type="element">a/b.c</dfn>`,
        `<div data-link-for="a/b"><p id="link-test"><a data-lt="c|a/b.c" data-link-type="element">x</a></p></div>`,
      ],
      [
        `<dfn id="d1" data-dfn-type="element">foo/bar</dfn><dfn id="d2" data-dfn-for="" data-dfn-type="element">.foo/bar</dfn>`,
        `<p id="link-test"><a data-lt="foo/bar|.foo/bar" data-link-type="element">x</a></p>`,
      ],
    ];
    for (const [dfns, link] of cases) {
      const doc = await makeRSDoc(
        makeStandardOps(null, `<section><p>${dfns}</p>${link}</section>`)
      );
      expect(doc.querySelector("#link-test a").hash).toBe("#d1");
    }
  });

  it("keeps a dot-split real dfn ahead of the literal slash title as before", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-dfn-for="a/b" data-dfn-type="element">c</dfn></p>
        <p><dfn id="d2" data-dfn-type="element">a/b.c</dfn></p>
        <p id="link-test"><a data-lt="a/b.c" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("reaches the dot-split dfn when a wrong-type literal slash dfn exists", async () => {
    const body = `
      <section>
        <p><dfn id="d1" data-dfn-for="package" data-dfn-type="element">opf/metadata</dfn></p>
        <p><dfn id="d2" data-dfn-type="method">package.opf/metadata</dfn></p>
        <p id="link-test"><a data-lt="package.opf/metadata" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#d1");
  });

  it("does not let a dot-split of a slash title block when its own title has no slash", async () => {
    const body = `
      <section>
        <p><dfn id="wrong" data-dfn-for="package/opf" data-dfn-type="method">metadata</dfn></p>
        <p><dfn id="fb" data-dfn-type="element">fallback</dfn></p>
        <p id="link-test"><a data-lt="package/opf.metadata|fallback" data-link-type="element">x</a></p>
      </section>
    `;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("#link-test a").hash).toBe("#fb");
  });
});
