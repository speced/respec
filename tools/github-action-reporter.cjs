/**
 * Jasmine reporter that creates failure annotations in GitHub PR.
 * jasmine-browser-runner calls it from Node with each spec's result.
 */

module.exports = { createReporter };

function createReporter() {
  const failures = [];
  return {
    specDone(result) {
      if (result.status === "failed") failures.push(parseFailure(result));
    },
    jasmineDone(result) {
      // A script that fails to load, or an afterAll that throws, belongs to no
      // spec, so only the run result carries it.
      const global = result.failedExpectations.map(parseGlobalFailure);
      print("group", "Failed tests");
      failures.concat(global).forEach(printFailure);
      print("endgroup");
      // dev-server.cjs runs several suites with one reporter; do not print
      // an earlier suite's failures again.
      failures.length = 0;
    },
  };
}

/**
 * @typedef {{ test: string[], file: string, line: string, col: string, message: string }} Failure
 * @returns {Failure}
 */
function parseFailure(result) {
  const [first] = result.failedExpectations;
  const message = first?.message ?? "";
  const { file, line, col } = parseLocation(first?.stack ?? "");
  // fullName is "Suite nested suite spec"; description is only the last part.
  const prefix = result.fullName.slice(
    0,
    result.fullName.length - result.description.length
  );
  const test = prefix.trim()
    ? [prefix.trim(), result.description]
    : [result.description];
  return { test, file, line, col, message };
}

/** @returns {Failure} */
function parseGlobalFailure(expectation) {
  const { file, line, col } = parseLocation(expectation.stack ?? "");
  return { test: [], file, line, col, message: expectation.message ?? "" };
}

/**
 * Chrome writes `at fn (http://host/__spec__/tests/x-spec.js:1:2)` and Firefox
 * writes `fn@http://host/__spec__/tests/x-spec.js:1:2`. Both contain the
 * repository-relative path after `/__spec__/`.
 * @param {string} stack
 */
function parseLocation(stack) {
  const match = stack.match(/\/__spec__\/([^\s:)]+):(\d+):(\d+)/);
  if (!match) return {};
  const [, file, line, col] = match;
  return { file, line, col };
}

/** @param {Failure} failure */
function printFailure(failure) {
  const { file, line, col, test, message } = failure;
  const msg = test
    .map((s, i) => `${" ".repeat(i * 2)}${s}`)
    .concat([message])
    .join("\n");
  const options = {};
  if (file) {
    options.file = file;
    if (line) options.line = line;
    if (col) options.col = col;
  }
  print("error", msg, options);
}

/**
 * @param {string} command
 * @param {string} message
 * @param {Record<string, string>} options
 */
function print(command, message = "", options = {}) {
  let optionsString = `${new URLSearchParams(options)}`
    .replace(/&/g, ",")
    .replace(/%2F/g, "/");
  if (optionsString) optionsString = ` ${optionsString}`;
  const msg = escapeData(message);
  const output = `::${command}${optionsString}::${msg}`;
  console.log(output);
}

/** @param {string} s */
function escapeData(s) {
  return s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}
