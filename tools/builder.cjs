#!/usr/bin/env node
"use strict";
const { styleText } = require("node:util");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const sade = require("sade");
const rolldown = require("rolldown");

const rootPath = p => path.join(__dirname, "..", p);
const rel = p => path.relative(process.cwd(), p);

/**
 * @param {object} opts
 * @param {RegExp[]} opts.include
 * @param {boolean} [opts.minify] Minify JS modules before embedding them.
 * @returns {import('rolldown').Plugin}
 */
function string(opts) {
  return {
    name: "string",
    transform(code, id) {
      if (!opts.include.some(re => re.test(id))) return;

      if (id.endsWith(".runtime.js")) {
        code = `(() => {\n${code}})()`;
      }
      if (opts.minify && id.endsWith(".js")) {
        const { minifySync } = require("rolldown/utils");
        const min = minifySync(id, code);
        if (min.errors.length) throw new Error(min.errors[0].message);
        code = min.code;
      }

      return {
        code: `export default ${JSON.stringify(code)};`,
        map: { mappings: "" },
        moduleType: "js",
      };
    },
  };
}

/**
 * Minifies the CSS in `*.css.js` modules. Each module is a plain string once
 * its `${}` values are resolved, so import it and minify the result, rather
 * than parse the template literal.
 * @returns {import('rolldown').Plugin}
 */
function minifyCss() {
  return {
    name: "minify-css",
    async transform(_code, id) {
      if (!id.endsWith(".css.js")) return;
      const { transform } = require("lightningcss");
      const { default: css } = await import(
        `${pathToFileURL(id).href}?v=${Date.now()}`
      );
      const { code } = transform({
        filename: id,
        code: Buffer.from(css),
        minify: true,
        // Without targets, media queries become range syntax (`width >= 30em`),
        // which older browsers do not read.
        targets: { chrome: 90 << 16, firefox: 90 << 16, safari: 15 << 16 },
      });
      return {
        code: `export default ${JSON.stringify(code.toString())};`,
        map: { mappings: "" },
        moduleType: "js",
      };
    },
  };
}

const Builder = {
  /**
   * Async function that gets the current version of ReSpec from package.json
   *
   * @returns {string} The version string.
   */
  getRespecVersion: () => {
    const packagePath = path.join(__dirname, "../package.json");
    const content = readFileSync(packagePath, "utf-8");
    return JSON.parse(content).version;
  },

  _getOptions(name, { debug }) {
    if (!name) {
      throw new TypeError("name is required");
    }
    const buildPath = path.join(__dirname, "../builds");
    const outFile = `respec-${name}.js`;
    const outPath = path.join(buildPath, outFile);
    const version = this.getRespecVersion();

    /** @type {import("rolldown").InputOptions} */
    const inputOptions = {
      input: require.resolve(`../profiles/${name}.js`),
      plugins: [
        string({
          minify: !debug,
          include: [/\.runtime\.js$/, /respec-worker\.js$/],
        }),
        !debug && minifyCss(),
      ],
      resolve: {
        // `text!` imports fail in the browser, so source builds fall back to
        // fetching the file. The bundle swaps them for the file's contents.
        alias: {
          "text!./clipboard.runtime.js": rootPath(
            "src/core/clipboard.runtime.js"
          ),
          "text!./diagrams.runtime.js": rootPath(
            "src/core/diagrams.runtime.js"
          ),
          "text!./dfn-panel.runtime.js": rootPath(
            "src/core/dfn-panel.runtime.js"
          ),
          "text!./highlight-vars.runtime.js": rootPath(
            "src/core/highlight-vars.runtime.js"
          ),
          "text!../../worker/respec-worker.js": rootPath(
            "worker/respec-worker.js"
          ),
        },
      },
      platform: "browser",
      transform: { define: { "import.meta.url": "_respecScriptUrl" } },
      onLog(level, log, defaultHandler) {
        if (log.code === "UNRESOLVED_IMPORT") throw new Error(log.message);
        if (log.code !== "CIRCULAR_DEPENDENCY") {
          defaultHandler(level, log);
        }
      },
    };

    /** @type {import("rolldown").OutputOptions} */
    const outputOptions = {
      file: outPath,
      codeSplitting: false,
      format: "iife",
      minify: !debug,
      sourcemap: true,
      banner: `window.respecVersion = "${version}";\n`,
      intro: `const _respecScriptUrl = (s => (s && s.tagName === 'SCRIPT' && s.src)
       || new URL(${JSON.stringify(outFile)}, document.baseURI).href)(document.currentScript);`,
    };

    return { inputOptions, outputOptions };
  },

  /**
   * @param {object} options
   * @param {string} options.name Name of the profile (in `/profiles` dierctory) to build.
   * @param {boolean} [options.debug] Don't run minifiers if true.
   */
  async build({ name, debug = false }) {
    const { inputOptions, outputOptions } = this._getOptions(name, { debug });
    console.log(`Building ${rel(inputOptions.input)}. Please wait...`);
    const bundle = await rolldown.rolldown(inputOptions);
    await bundle.write(outputOptions);
    console.log(`  Wrote ${rel(outputOptions.file)}.`);
  },

  watch({ name, debug }) {
    const { inputOptions, outputOptions } = this._getOptions(name, { debug });
    const watcher = rolldown.watch({ ...inputOptions, output: outputOptions });
    watcher.on("event", async ev => {
      switch (ev.code) {
        case "BUNDLE_START":
          console.log(`Building ${rel(inputOptions.input)}. Please wait...`);
          break;
        case "BUNDLE_END":
          console.log(
            `  Wrote ${rel(ev.output[0])} in ${ev.duration}ms.`,
            "Watching for file changes..."
          );
          await ev.result.close();
          break;
        case "ERROR":
          console.log(ev.error);
          break;
      }
    });
    return watcher;
  },
};

exports.Builder = Builder;
if (require.main === module) {
  sade("./tools/builder.cjs <profile>", true)
    .describe(
      "Builder builds a ReSpec profile. Profile must be in the profiles/ folder (e.g., w3c.js)"
    )
    .example(`w3c ${styleText("dim", "# Build W3C profile.")}`)
    .example(
      `w3c --debug ${styleText("dim", "# Build W3C profile without optimizations.")}`
    )
    .option("-d, --debug", "Disable optimization to ease debugging", false)
    .option("-w, --watch", "Automatically re-build on file changes", false)
    .action(async (profile, opts) => {
      if (opts.watch) {
        Builder.watch({ name: profile, debug: opts.debug });
        return;
      }
      try {
        await Builder.build({ name: profile, debug: opts.debug });
      } catch (err) {
        console.error(styleText("red", err.stack));
        return process.exit(1);
      }
    })
    .parse(process.argv, {
      unknown: flag => console.error(`Unknown option: ${flag}`),
    });
}
