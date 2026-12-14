const { createReporter } = require("../tools/github-action-reporter.cjs");

/** The workflow commands the reporter prints for one run. */
function annotate({ specs = [], done = { failedExpectations: [] } }) {
  const lines = [];
  spyOn(console, "log").and.callFake(line => lines.push(line));
  const reporter = createReporter();
  specs.forEach(spec => reporter.specDone(spec));
  reporter.jasmineDone(done);
  return lines;
}

describe("GitHub annotation reporter", () => {
  it("annotates a failed spec with its file and position", () => {
    const lines = annotate({
      specs: [
        {
          status: "failed",
          fullName: "Suite spec",
          description: "spec",
          failedExpectations: [
            {
              message: "boom",
              stack: "at fn (http://host/__spec__/tests/a-spec.js:3:4)",
            },
          ],
        },
      ],
    });
    expect(lines).toContain(
      "::error file=tests/a-spec.js,line=3,col=4::Suite%0A  spec%0Aboom"
    );
  });

  it("annotates an error that belongs to no spec", () => {
    const lines = annotate({
      done: {
        failedExpectations: [
          { message: "Uncaught Error: Failed to load http://host/x.js" },
        ],
      },
    });
    expect(lines).toContain(
      "::error::Uncaught Error: Failed to load http://host/x.js"
    );
  });

  it("prints no annotation for a clean run", () => {
    const lines = annotate({});
    expect(lines.filter(line => line.startsWith("::error"))).toEqual([]);
  });
});
