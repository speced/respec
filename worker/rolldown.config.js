import { defineConfig } from "rolldown";

export default defineConfig([
  {
    input: "worker/respec-highlight.js",
    output: {
      dir: "builds/",
      format: "iife",
      name: "hljs",
      minify: true,
    },
  },
  {
    input: "js/deps/pele.js",
    output: {
      file: "builds/respec-pele.js",
      format: "iife",
      name: "pele",
      minify: true,
    },
  },
  {
    input: "worker/respec-worker.js",
    output: {
      dir: "builds/",
    },
  },
]);
