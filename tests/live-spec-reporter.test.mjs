import { fileURLToPath, pathToFileURL } from "node:url";
import { LiveSpecReporter } from "./live-spec-reporter.mjs";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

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
  let savedBrowsers;
  beforeEach(() => {
    savedBrowsers = process.env.BROWSERS;
    delete process.env.BROWSERS;
  });
  afterEach(() => {
    if (savedBrowsers === undefined) delete process.env.BROWSERS;
    else process.env.BROWSERS = savedBrowsers;
  });

  it("prints a command that names the config to run", () => {
    const output = seedHint(
      new LiveSpecReporter("tests/x/jasmine-browser.mjs")
    );
    expect(output).toContain(
      "(npx jasmine-browser-runner runSpecs --config=tests/x/jasmine-browser.mjs --seed=12345)"
    );
  });

  it("starts the command with the browser the run used", () => {
    process.env.BROWSERS = "headlessFirefox";
    const output = seedHint(
      new LiveSpecReporter("tests/x/jasmine-browser.mjs")
    );
    expect(output).toContain(
      "(BROWSERS=headlessFirefox npx jasmine-browser-runner runSpecs"
    );
  });

  it("refuses to be created without a config file", () => {
    expect(() => new LiveSpecReporter()).toThrowError(/config file/);
  });

  for (const suite of ["unit", "spec"]) {
    it(`names the real ${suite} config file`, async () => {
      const file = path.join(here, suite, "jasmine-browser.mjs");
      const { default: config } = await import(pathToFileURL(file).href);
      const [reporter] = config.reporters;
      const [, printed] = seedHint(reporter).match(/--config=(\S+) /) ?? [];
      expect(path.join(root, printed ?? "")).toBe(file);
    });
  }
});
