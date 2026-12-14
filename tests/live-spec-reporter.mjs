// @ts-check
// Prints each spec's name, result and time as the runner reports it, and keeps
// the built-in console reporter's failure summary and seed line.
import { format, styleText } from "node:util";
import { createRequire } from "node:module";

const { ConsoleReporter } = createRequire(import.meta.url)(
  "jasmine-browser-runner"
);

const SLOW_SPEC_MS = 300;
const BROWSER_FLAG = /^--browser=(.+)$/;
const RESULT_LABEL = {
  passed: "ok",
  failed: "FAIL",
  pending: "pending",
  notApplicable: "n/a",
};
const RESULT_COLOR = {
  passed: "green",
  failed: "red",
  pending: "yellow",
  notApplicable: "gray",
};

const toStdout = (...args) => process.stdout.write(format(...args));
const discard = () => {};

export class LiveSpecReporter extends ConsoleReporter {
  /**
   * @param {string} command how to run this suite, such as "pnpm test:unit"
   * @param {string} browser the browser the config chose
   * @param {string[]} [argv] the runner's command line arguments
   */
  constructor(command, browser, argv = process.argv.slice(2)) {
    super();
    if (!command || !browser) {
      throw new Error(
        "LiveSpecReporter needs the command that runs the suite and its browser."
      );
    }
    // Print the browser the run used: the runner lets the last --browser= flag
    // override the config, so reading only the config reruns another browser.
    const [, flagged] =
      argv.map(arg => arg.match(BROWSER_FLAG)).findLast(Boolean) ?? [];
    const used = flagged ?? browser;
    this.configure({
      randomSeedReproductionCmd: seed =>
        `${command} --seed=${seed} --browser=${used}`,
    });
  }

  specDone(result) {
    // The parent still has to record the spec for its summary, but its '.' and
    // 'F' marks would be glued onto our lines, so mute it for this call.
    this.configure({ print: discard });
    super.specDone(result);
    this.configure({ print: toStdout });

    const label = RESULT_LABEL[result.status];
    if (!label) return;
    const time =
      typeof result.duration === "number" ? ` (${result.duration} ms)` : "";
    const slow =
      result.duration > SLOW_SPEC_MS ? ` ${styleText("yellow", "SLOW")}` : "";
    const coloredLabel = styleText(RESULT_COLOR[result.status], label);
    process.stdout.write(`${coloredLabel} ${result.fullName}${time}${slow}\n`);
  }
}
