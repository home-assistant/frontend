/**
 * @vitest-environment node
 */

import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const loader = require("../../build-scripts/minify-template-literals-loader.cjs");

const runLoader = (source) =>
  new Promise((resolve, reject) => {
    const warnings = [];
    loader.call(
      {
        async: () => (err, code) =>
          err ? reject(err) : resolve({ code, warnings }),
        getOptions: () => ({ browserslistEnv: "modern" }),
        emitWarning: (warning) => warnings.push(warning),
        resourcePath: "test.js",
      },
      source,
      null,
      null
    );
  });

describe("minify-template-literals-loader", () => {
  it("adds no space between an expression and a non-breaking space", async () => {
    const { code } = await runLoader(
      // eslint-disable-next-line no-template-curly-in-string
      "export default html`<p>${1}&nbsp;<span>${2}</span>&nbsp;${3} > 1</p>`;"
    );

    expect(code).toBe(
      // eslint-disable-next-line no-template-curly-in-string
      "export default html`<p>${1}\u00a0<span>${2}</span>\u00a0${3} > 1</p>`;"
    );
  });

  it("keeps every expression in a class attribute", async () => {
    const template =
      // eslint-disable-next-line no-template-curly-in-string
      'export default html`<p class="${1} ${2} a-${3}" title="1 < 2">${4}</p>`;';
    const { code } = await runLoader(template);

    expect(code ?? template).toBe(template);
  });
});
