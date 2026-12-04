import { defineConfig } from "rolldown";

export default defineConfig({
  input: "js/deps/pluralize.js",
  output: {
    dir: "js/deps/builds/",
    format: "esm",
  },
});
