import { flushIframes, makeRSDoc, makeStandardOps } from "../SpecHelper.js";

describe("Core — Style", () => {
  afterAll(flushIframes);
  it("includes ReSpec's style element", async () => {
    const doc = await makeRSDoc(makeStandardOps());
    const style = doc.getElementById("respec-mainstyle");
    expect(style).toBeTruthy();
  });

  it("keeps the following content below a heading when the section is a wrapping flex row", async () => {
    const body = `
      <style>#flex-section { display: flex; flex-wrap: wrap; }</style>
      <section id="flex-section">
        <h2>Heading</h2>
        <p id="after">Following paragraph.</p>
      </section>`;
    const ops = makeStandardOps({ addSectionLinks: true }, body);
    const doc = await makeRSDoc(ops, null, "display: block; width: 600px");
    const section = doc.getElementById("flex-section");
    const wrapper = section.querySelector(":scope > .header-wrapper");
    const after = doc.getElementById("after");
    const sectionWidth = section.getBoundingClientRect().width;
    expect(sectionWidth).toBeGreaterThan(0);
    expect(wrapper.getBoundingClientRect().width).toBeCloseTo(sectionWidth, 0);
    expect(after.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      wrapper.getBoundingClientRect().bottom
    );
  });
});
