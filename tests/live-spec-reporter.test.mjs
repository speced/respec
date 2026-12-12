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
