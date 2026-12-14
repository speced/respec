/**
 * This tools lets one effectively run:
 *  $ pnpm build:w3c
 *  $ pnpm run server
 *  $ pnpm test:unit + test:integration
 * with ability to:
 *  - build/test when a file changes
 *  - build/test on a single keypress (interactive mode)
 */

const path = require("path");
const { createServer } = require("http");
const chokidar = require("chokidar");
const serve = require("serve-handler");
const { styleText } = require("node:util");
const { pathToFileURL } = require("node:url");
const sade = require("sade");
const { runSpecs } = require("jasmine-browser-runner");
const serveConfig = require("../serve.json");
const { Builder } = require("./builder.cjs");

const SERVE_PORT = 8000;

/**
 * Loads the jasmine-browser-runner config of one suite.
 * @param {string} suite folder name under tests/, "unit" or "spec"
 */
async function loadConfig(suite) {
  const configPath = path.join(
    __dirname,
    "..",
    "tests",
    suite,
    "jasmine-browser.mjs"
  );
  const { default: config } = await import(pathToFileURL(configPath).href);
  return config;
}

/**
 * Runs the unit and integration suites with jasmine-browser-runner. Each run
 * starts its own server and browser, so a run costs more than a warm browser.
 */
class TestRunner {
  /**
   * @param {string} [browser]
   * @param {string} [filter] only run specs whose full name contains this text
   */
  constructor(browser, filter = "") {
    // The suite configs read this when they load.
    // sade passes `true` for a flag given without a value.
    if (browser && typeof browser === "string") {
      process.env.BROWSERS = browser;
    }
    this._filter = filter && typeof filter === "string" ? filter : undefined;
    this._isActive = false;
  }

  async run() {
    if (this._isActive) return;

    this._isActive = true;
    try {
      for (const suite of ["unit", "spec"]) {
        const config = await loadConfig(suite);
        // A failing suite must not end the watcher, so keep the exit code.
        await runSpecs(
          { ...config, filter: this._filter },
          { setExitCode: () => {} }
        );
      }
    } finally {
      this._isActive = false;
    }
  }
}

sade("./tools/dev-server.js", true)
  .option("-p, --profile", "Name of profile to build.", "w3c")
  .option("-i, --interactive", "Run in interactive mode.", false)
  .option("--browser", 'Browser to run the tests in (e.g., "headlessChrome").')
  .option("--grep", "Only run specs whose full name contains this text")
  .action(opts => run(opts))
  .parse(process.argv, {
    unknown: flag => console.error(`Unknown option: ${flag}`),
  });

async function run(args) {
  let isActive = false;
  const testRunner = new TestRunner(args.browser, args.grep);
  const devServer = createServer((req, res) => serve(req, res, serveConfig));
  devServer.on("error", onError);

  if (args.interactive) {
    registerStdinHandler();
  } else {
    const paths = ["./src", "./tests/spec", "./tests/unit"];
    const watcher = chokidar.watch(paths, { ignoreInitial: true });
    watcher.on("all", onFileChange);
    watcher.on("error", onError);
  }

  devServer.listen(SERVE_PORT);
  await printWelcomeMessage(args);

  if (!args.interactive) {
    await buildAndTest();
  }

  function registerStdinHandler() {
    // https://stackoverflow.com/a/12506613
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    stdin.on("data", async key => {
      // Raw mode disables the terminal's own Ctrl+C, so quit here even mid-run.
      if (key === "\u0003") return process.exit(0);

      if (isActive) {
        // do nothing if already active
        return process.stdout.write(key);
      }

      switch (key) {
        case "q":
          return process.exit(0);
        case "t":
          return await buildAndTest();
        case "T":
          return await buildAndTest({ preventBuild: true });
        case "h":
          return printWelcomeMessage(args);
        default:
          process.stdout.write(key);
      }
    });
  }

  async function buildAndTest({ preventBuild = false } = {}) {
    if (isActive) return;
    try {
      isActive = true;
      if (!preventBuild) {
        await Builder.build({ name: args.profile, debug: true });
      }
      await testRunner.run();
    } catch (err) {
      console.error(styleText("red", err.stack));
    } finally {
      isActive = false;
    }
  }

  async function onError(err) {
    console.error(styleText("red", err.stack));
    process.exit(1);
  }

  async function onFileChange(_event, file) {
    const preventBuild = file.startsWith("tests");
    await buildAndTest({ preventBuild });
  }
}

async function printWelcomeMessage(args) {
  const messages = [
    ["dev server", `http://localhost:${SERVE_PORT}/examples/`],
    [
      "file watcher",
      `${args.interactive ? "NOT " : ""}watching for changes...`,
    ],
  ];
  if (args.interactive) {
    messages.push(["<keypress> t", "build and run tests"]);
    messages.push(["<keypress> T", "run tests only"]);
    messages.push(["<keypress> h", "print this help message"]);
    messages.push(["<keypress> q", "quit"]);
  }

  const message = messages
    .map(([title, text]) => {
      return (
        styleText(["white", "bold"], `${title}:`.padEnd(30)) +
        styleText("white", text)
      );
    })
    .join("\n");

  const boxOptions = {
    padding: 1,
    borderColor: "green",
    borderStyle: "bold",
    backgroundColor: "black",
  };
  const { default: boxen } = await import("boxen");
  console.log(boxen(message, boxOptions));
}
