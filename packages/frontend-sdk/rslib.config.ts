import { defineConfig } from "@rslib/core";

// Bundleless build: every source file becomes its own ESM file, so consumers'
// bundlers only include what they import.
export default defineConfig({
  source: {
    entry: { index: ["./src/**/*.ts"] },
    tsconfigPath: "./tsconfig.json",
  },
  lib: [
    {
      format: "esm",
      bundle: false,
      syntax: "es2021",
      dts: true,
      output: { target: "web", distPath: { root: "./dist" } },
    },
  ],
});
