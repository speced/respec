// @ts-check
import { createConfig } from "../jasmine-browser.base.mjs";

export default createConfig(
  ["tests/spec/**/*-spec.js"],
  "pnpm test:integration"
);
