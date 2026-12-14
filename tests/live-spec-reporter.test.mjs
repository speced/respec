import { fileURLToPath, pathToFileURL } from "node:url";
import { LiveSpecReporter } from "./live-spec-reporter.mjs";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The line the reporter prints after a run, for the seed `12345`. */
function seedHint(reporter) {
  let output = "";
  reporter.configure({ print: text => (output += text) });
  const order = { random: true, seed: "12345" };
  reporter.jasmineStarted({ order });
  reporter.jasmineDone({ overallStatus: "passed", totalTime: 0, order });
  return output;
}

describe("LiveSpecReporter seed hint", () => {
  it("prints a command that reruns the suite in the config's browser", () => {
    const output = seedHint(
      new LiveSpecReporter("pnpm test:x", "headlessChrome", [])
    );
    expect(output).toContain(
      "(pnpm test:x --seed=12345 --browser=headlessChrome)"
    );
  });

  it("prints the browser from the command line instead of the config's", () => {
    const argv = ["--config=x.mjs", "--browser=headlessFirefox"];
    const output = seedHint(
      new LiveSpecReporter("pnpm test:x", "headlessChrome", argv)
    );
    expect(output).toContain("--browser=headlessFirefox)");
    expect(output).not.toContain("headlessChrome");
  });

  it("prints the last --browser flag, as the runner uses", () => {
    const argv = ["--browser=safari", "--browser=headlessFirefox"];
    const output = seedHint(
      new LiveSpecReporter("pnpm test:x", "headlessChrome", argv)
    );
    expect(output).toContain("--browser=headlessFirefox)");
  });

  it("ignores a --browser flag with no value", () => {
    const output = seedHint(
      new LiveSpecReporter("pnpm test:x", "headlessChrome", ["--browser="])
    );
    expect(output).toContain("--browser=headlessChrome)");
  });

  it("refuses to be created without a command", () => {
    expect(
      () => new LiveSpecReporter(undefined, "headlessChrome")
    ).toThrowError(/command/);
  });

  it("refuses to be created without a browser", () => {
    expect(() => new LiveSpecReporter("pnpm test:x")).toThrowError(/browser/);
  });

  for (const [suite, command] of [
    ["unit", "pnpm test:unit"],
    ["spec", "pnpm test:integration"],
  ]) {
    it(`names the command that runs the real ${suite} suite`, async () => {
      const file = path.join(here, suite, "jasmine-browser.mjs");
      const { default: config } = await import(pathToFileURL(file).href);
      const [reporter] = config.reporters;
      expect(seedHint(reporter)).toContain(
        `(${command} --seed=12345 --browser=`
      );
    });
  }

  it("maps the browser name CI sets in BROWSERS to the runner's name", async () => {
    const saved = process.env.BROWSERS;
    process.env.BROWSERS = "FirefoxHeadless";
    try {
      const base = path.join(here, "jasmine-browser.base.mjs");
      const { createConfig } = await import(
        `${pathToFileURL(base).href}?alias`
      );
      const [reporter] = createConfig(["x"], "pnpm test:x").reporters;
      expect(seedHint(reporter)).toContain("--browser=headlessFirefox)");
    } finally {
      if (saved === undefined) delete process.env.BROWSERS;
      else process.env.BROWSERS = saved;
    }
  });
});

describe("LiveSpecReporter spec lines", () => {
  let reporter;
  let writeSpy;
  let savedForceColor;
  let savedNoColor;

  beforeEach(() => {
    savedForceColor = process.env.FORCE_COLOR;
    savedNoColor = process.env.NO_COLOR;
    writeSpy = spyOn(process.stdout, "write");
    reporter = new LiveSpecReporter("pnpm test:x", "headlessChrome", []);
  });

  afterEach(() => {
    if (savedForceColor === undefined) delete process.env.FORCE_COLOR;
    else process.env.FORCE_COLOR = savedForceColor;
    if (savedNoColor === undefined) delete process.env.NO_COLOR;
    else process.env.NO_COLOR = savedNoColor;
  });

  it("starts a passed spec line with the green escape code and ok when FORCE_COLOR=1", () => {
    process.env.FORCE_COLOR = "1";
    delete process.env.NO_COLOR;
    reporter.specDone({
      status: "passed",
      fullName: "suite passes",
      duration: 12,
    });
    expect(writeSpy).toHaveBeenCalledTimes(1);
    const line = writeSpy.calls.mostRecent().args[0];
    expect(line.startsWith("\x1b[32mok\x1b[39m ")).toBe(true);
    expect(line).toBe("\x1b[32mok\x1b[39m suite passes (12 ms)\n");
  });

  it("uses the red escape code for a failed spec when FORCE_COLOR=1", () => {
    process.env.FORCE_COLOR = "1";
    delete process.env.NO_COLOR;
    reporter.specDone({
      status: "failed",
      fullName: "suite fails",
      duration: 8,
    });
    expect(writeSpy).toHaveBeenCalledTimes(1);
    const line = writeSpy.calls.mostRecent().args[0];
    expect(line).toBe("\x1b[31mFAIL\x1b[39m suite fails (8 ms)\n");
  });

  it("uses the yellow escape code for a pending spec when FORCE_COLOR=1", () => {
    process.env.FORCE_COLOR = "1";
    delete process.env.NO_COLOR;
    reporter.specDone({
      status: "pending",
      fullName: "suite pending",
      duration: 0,
    });
    expect(writeSpy).toHaveBeenCalledTimes(1);
    const line = writeSpy.calls.mostRecent().args[0];
    expect(line).toBe("\x1b[33mpending\x1b[39m suite pending (0 ms)\n");
  });

  it("ends specs slower than 300 ms with yellow SLOW and omits it at 300 ms", () => {
    process.env.FORCE_COLOR = "1";
    delete process.env.NO_COLOR;

    reporter.specDone({
      status: "passed",
      fullName: "slow spec",
      duration: 301,
    });
    const slowLine = writeSpy.calls.mostRecent().args[0];
    expect(slowLine.endsWith(" \x1b[33mSLOW\x1b[39m\n")).toBe(true);

    reporter.specDone({
      status: "passed",
      fullName: "boundary spec",
      duration: 300,
    });
    const boundaryLine = writeSpy.calls.mostRecent().args[0];
    expect(boundaryLine).not.toContain("SLOW");
    expect(boundaryLine).toBe("\x1b[32mok\x1b[39m boundary spec (300 ms)\n");
  });

  it("prints a plain text line with no escape codes when NO_COLOR=1 and FORCE_COLOR is unset", () => {
    delete process.env.FORCE_COLOR;
    process.env.NO_COLOR = "1";
    reporter.specDone({
      status: "passed",
      fullName: "plain spec",
      duration: 42,
    });
    expect(writeSpy).toHaveBeenCalledTimes(1);
    const line = writeSpy.calls.mostRecent().args[0];
    expect(line).toBe("ok plain spec (42 ms)\n");
    expect(line).not.toContain("\x1b");
  });

  it("prints nothing when the result status is not in the label table", () => {
    process.env.FORCE_COLOR = "1";
    delete process.env.NO_COLOR;
    reporter.specDone({
      status: "excluded",
      fullName: "excluded spec",
      duration: 0,
    });
    expect(writeSpy).not.toHaveBeenCalled();
  });
});
