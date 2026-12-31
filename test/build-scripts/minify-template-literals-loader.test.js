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

const runtimeCSS = (code, ...values) =>
  // eslint-disable-next-line no-new-func
  new Function("css", "values", code.replace("export default", "return"))(
    (strings, ...expressions) =>
      strings.reduce(
        (result, string, index) =>
          result + string + (index < expressions.length ? "<expr>" : ""),
        ""
      ),
    values
  );

const minifyCSSTemplate = async (template) => {
  const { code, warnings } = await runLoader(
    `export default css\`${template}\`;`
  );
  return { css: runtimeCSS(code), warnings };
};

describe("minify-template-literals-loader", () => {
  it("keeps quotes inside CSS strings intact", async () => {
    const { css } = await minifyCSSTemplate(`
      .label::before,
      .label::after {
        content: '"';
        visibility: hidden;
      }
      .next {
        color: red;
      }
    `);

    expect(css).toBe(
      '.label:before,.label:after{content:"\\"";visibility:hidden}.next{color:red}'
    );
  });

  it("keeps CSS escapes written in the source", async () => {
    const { css } = await minifyCSSTemplate(
      String.raw`.quote::before { content: "\\201C"; }`
    );

    expect(css).toBe('.quote:before{content:"“"}');
  });

  it("escapes backticks and dollar braces in the minified CSS", async () => {
    const { css } = await minifyCSSTemplate(
      String.raw`.a::before { content: "\` \${x}"; }`
    );

    // eslint-disable-next-line no-template-curly-in-string
    expect(css).toBe('.a:before{content:"` ${x}"}');
  });

  it("keeps template expressions in place", async () => {
    const { code, warnings } = await runLoader(
      // eslint-disable-next-line no-template-curly-in-string
      'export default css`.a { color: ${"red"}; content: \'"\'; }`;'
    );

    expect(warnings).toEqual([]);
    expect(runtimeCSS(code)).toBe('.a{color:<expr>;content:"\\""}');
  });

  it("keeps CSS escapes that run into a template expression", async () => {
    for (const template of [
      // eslint-disable-next-line no-template-curly-in-string
      'export default css`.a::before { content: "\\\\${2014}"; }`;',
      // eslint-disable-next-line no-template-curly-in-string
      'export default css`.a::before { content: "\\\\2${20}"; }`;',
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { code } = await runLoader(template);
      expect(code).toBe(template);
    }
  });

  it("minifies templates that only hold declarations", async () => {
    const { css, warnings } = await minifyCSSTemplate(`
      color: red;
      content: '"';
    `);

    expect(warnings).toEqual([]);
    expect(css).toBe('color:red;content:"\\""');
  });
});
