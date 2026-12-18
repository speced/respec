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

  it("uses data-dfn-for in generated IDs for duplicate terms", async () => {
    const body = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn data-dfn-for="Request">state</dfn>
          <dfn data-dfn-for="Response">state</dfn>
          <a data-link-for="Request" data-link-type="dfn" id="requestState">state</a>
          <a data-link-for="Response" data-link-type="dfn" id="responseState">state</a>
        </p>
      </section>`;
    const ops = makeStandardOps(null, body);
    const doc = await makeRSDoc(ops);
    const [requestState, responseState] = doc.querySelectorAll("dfn");
    expect(requestState.id).toBe("dfn-request-state");
    expect(responseState.id).toBe("dfn-response-state");

    const requestStateLink = doc.getElementById("requestState");
    const responseStateLink = doc.getElementById("responseState");
    expect(requestStateLink.hash).toBe("#dfn-request-state");
    expect(responseStateLink.hash).toBe("#dfn-response-state");
  });

  it("keeps the plain id of a term and prefixes only the one that shares its title", async () => {
    const body = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn>state</dfn>
          <dfn data-dfn-for="Request">state</dfn>
        </p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const [plain, requestState] = doc.querySelectorAll("dfn");
    expect(plain.id).toBe("dfn-state");
    expect(requestState.id).toBe("dfn-request-state");
  });

  it("keeps the plain id when one dfn lists several data-dfn-for values", async () => {
    const body = `<section><h2>Test section</h2><p><dfn data-dfn-for="Request, Response">state</dfn></p></section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.querySelector("dfn").id).toBe("dfn-state");
  });

  it("treats data-dfn-for lists that differ only in spacing as the same", async () => {
    const body = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn data-dfn-type="attribute" data-dfn-for="A, B">value</dfn>
          <dfn data-dfn-type="method" data-dfn-for="A,B">value</dfn>
        </p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const [first, second] = doc.querySelectorAll("dfn");
    expect(first.id).toBe("dfn-value");
    expect(second.id).toBe("dfn-value-0");
  });

  it("treats data-dfn-for lists that differ only in order or repeats as the same", async () => {
    const body = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn data-dfn-type="attribute" data-dfn-for="A, B">value</dfn>
          <dfn data-dfn-type="method" data-dfn-for="B,A">value</dfn>
          <dfn data-dfn-type="event" data-dfn-for="B, A, B">value</dfn>
        </p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const ids = [...doc.querySelectorAll("dfn")].map(dfn => dfn.id);
    expect(ids).toEqual(["dfn-value", "dfn-value-0", "dfn-value-1"]);
  });

  it("does not prefix a dfn because another one has an id of its own", async () => {
    const body = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn id="my-own-id" data-dfn-for="Window">type</dfn>
          <dfn data-dfn-for="Event">type</dfn>
        </p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    expect(doc.getElementById("my-own-id")).toBeTruthy();
    expect(doc.querySelectorAll("dfn")[1].id).toBe("dfn-type");
  });

  it("does not prefix a dfn because another one has an authored id starting with dfn-", async () => {
    const body = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn id="dfn-window-type" data-dfn-for="Window">type</dfn>
          <dfn data-dfn-for="Event">type</dfn>
        </p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const [authored, generated] = doc.querySelectorAll("dfn");
    expect(authored.id).toBe("dfn-window-type");
    expect(generated.id).toBe("dfn-type");
  });

  it("counts a dfn once per term when it is listed under several terms", async () => {
    const body = `
      <section>
        <h2>Test section</h2>
        <p>
          <dfn data-dfn-for="Request" data-lt="state|status">state</dfn>
          <dfn data-dfn-for="Response">status</dfn>
        </p>
      </section>`;
    const doc = await makeRSDoc(makeStandardOps(null, body));
    const [request, response] = doc.querySelectorAll("dfn");
    expect(request.id).toBe("dfn-state");
    expect(response.id).toBe("dfn-response-status");
  });

  it("gives same-text dfns with different multi-word data-dfn-for values stable ids", async () => {
    const wall = `<p><dfn data-export="" data-dfn-for="wall clock">unsafe current time</dfn></p>`;
    const monotonic = `<p><dfn data-export="" data-dfn-for="monotonic clock">unsafe current time</dfn></p>`;
    for (const [first, second] of [
      [wall, monotonic],
      [monotonic, wall],
    ]) {
      const body = `<section><h2>Clocks</h2>${first}${second}</section>`;
      const doc = await makeRSDoc(makeStandardOps(null, body));
      const wallDfn = doc.getElementById("dfn-wall-clock-unsafe-current-time");
      const monotonicDfn = doc.getElementById(
        "dfn-monotonic-clock-unsafe-current-time"
      );
      expect(wallDfn?.dataset.dfnFor).toBe("wall clock");
      expect(monotonicDfn?.dataset.dfnFor).toBe("monotonic clock");
    }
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
});
