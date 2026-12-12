// @ts-check
import { createConfig } from "../jasmine-browser.base.mjs";

export default createConfig(
  ["tests/unit/**/*-spec.js"],
  "tests/unit/jasmine-browser.mjs"
);
