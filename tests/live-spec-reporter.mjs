// @ts-check
// Prints each spec's name, result and time as the runner reports it, and keeps
// the built-in console reporter's failure summary and seed line.
import { createRequire } from "node:module";
import { format } from "node:util";

const { ConsoleReporter } = createRequire(import.meta.url)(
  "jasmine-browser-runner"
);

const SLOW_SPEC_MS = 300;
const RESULT_LABEL = {
  passed: "ok",
  failed: "FAIL",
  pending: "pending",
  notApplicable: "n/a",
};

const toStdout = (...args) => process.stdout.write(format(...args));
const discard = () => {};

export class LiveSpecReporter extends ConsoleReporter {
  constructor() {
    super();
    // Same seed hint jasmine-browser-runner gives its own console reporter.
    this.configure({
      randomSeedReproductionCmd: seed =>
        `jasmine-browser-runner runSpecs --seed=${seed}`,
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
    const slow = result.duration > SLOW_SPEC_MS ? " SLOW" : "";
    process.stdout.write(`${label} ${result.fullName}${time}${slow}\n`);
  }
}
