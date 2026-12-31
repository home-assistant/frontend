// rspack/webpack loader that minifies the HTML, SVG, and CSS inside lit
// tagged template literals using `minify-literals` (html-minifier +
// lightningcss). Replaces the unmaintained babel-plugin-template-html-minifier.
//
// It runs between swc and babel: swc has already stripped TS types and
// decorators (so minify-literals' acorn parser only sees plain ESM), but the
// `html`/`css`/`svg` tagged templates are still intact at ES2021. Running after
// babel instead would miss the legacy build, where babel lowers the templates
// to `_taggedTemplateLiteral()` calls that no longer look like tagged templates.

const remapping = require("@ampproject/remapping");

// minify-literals is ESM-only, so load it via dynamic import from this CJS loader.
// Also map to cache loader promises per environment (e.g., 'modern', 'legacy')
const loaderInitPromises = new Map();
const initLoader = (browserslistEnv) => {
  if (!loaderInitPromises.has(browserslistEnv)) {
    loaderInitPromises.set(
      browserslistEnv,
      Promise.all([
        import("minify-literals"),
        import("browserslist"),
        import("lightningcss"),
      ]).then(([minifyModule, browserslistModule, lightningcssModule]) => {
        const browserslist = browserslistModule.default;
        const { browserslistToTargets } = lightningcssModule;
        const rawTargets = browserslist(null, { env: browserslistEnv });
        if (!rawTargets.length) {
          throw new Error(
            `No browsers resolved for browserslist environment "${browserslistEnv}"`
          );
        }
        const lightningcssTargets = browserslistToTargets(rawTargets);

        return {
          minifyHTMLLiterals: minifyModule.minifyHTMLLiterals,
          transformCSS: lightningcssModule.transform,
          lightningcssTargets,
          // With the legacy floor at Chrome 67, lightningcss rewrites rgba()
          // to 8-digit hex (#rrggbbaa). Some kiosk webviews served the legacy
          // build (e.g. Shelly Wall Display) can't parse that, so any
          // var(--divider-color) border falls back to currentColor. Always
          // compile hex alpha colors to rgba() in legacy builds.
          lightningcssInclude: browserslistEnv.startsWith("legacy")
            ? lightningcssModule.Features.HexAlphaColors
            : 0,
        };
      })
    );
  }
  return loaderInitPromises.get(browserslistEnv);
};

// HTML options mirror the previous babel-plugin-template-html-minifier config
// (html-minifier is option-compatible with html-minifier-terser). CSS in
// css`` templates goes through minifyCSSTemplate below, inline <style> through
// minify-literals' lightningcss. We pass in the targets from browserslist so
// lightningcss can minify CSS appropriately for the build environment.
//
// `keepClosingSlash` is required for `svg`` templates: SVG elements such as
// `<path />` and `<circle />` are not void elements in HTML, so dropping the
// trailing slash would break the markup. It is harmless for HTML.
const htmlOptions = {
  caseSensitive: true,
  collapseWhitespace: true,
  conservativeCollapse: true,
  decodeEntities: true,
  ignoreCustomFragments: [/@TEMPLATE_EXPRESSION_*/],
  keepClosingSlash: true,
  removeComments: true,
  removeRedundantAttributes: true,
};

const TEMPLATE_ESCAPES = {
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
  0: "\0",
};

const cookTemplateText = (raw) =>
  raw.replace(
    /\\(u\{[\dA-Fa-f]+\}|u[\dA-Fa-f]{4}|x[\dA-Fa-f]{2}|\r\n|[\s\S])/g,
    (_match, seq) => {
      if (seq.length > 1 && (seq[0] === "u" || seq[0] === "x")) {
        return String.fromCodePoint(
          parseInt(seq.slice(1).replace(/[{}]/g, ""), 16)
        );
      }
      if (/^(?:\r\n|[\n\r\u2028\u2029])$/.test(seq)) {
        return "";
      }
      return TEMPLATE_ESCAPES[seq] ?? seq;
    }
  );

const escapeTemplateText = (text) =>
  text.replace(/[\\`]|\$\{/g, (match) => `\\${match}`);

// minify-literals passes css`` templates to lightningcss as raw source text and
// writes the result back as is, so an escape lightningcss adds, such as the one
// in `content:"\""`, would be read as a template literal escape at runtime.
// Minify the cooked text instead and escape the result for the template.
// A CSS escape that runs into a ${} expression, as in `"\\${code}"`, would
// lose its backslash to the placeholder minify-literals puts there.
const ESCAPE_BEFORE_EXPRESSION =
  /(?<!\\)(?:\\\\)*\\[\dA-Fa-f]{0,5}@TEMPLATE_EXPRESSION/;

const minifyCSSTemplate = (transformCSS, cssOptions, warn) => (raw) => {
  const css = cookTemplateText(raw);
  if (ESCAPE_BEFORE_EXPRESSION.test(css)) {
    return raw;
  }
  const transform = (code) =>
    transformCSS({
      filename: "style.css",
      code: Buffer.from(code),
      minify: true,
      ...cssOptions,
    }).code.toString();

  let minified;
  try {
    minified = transform(css);
  } catch (stylesheetError) {
    // css`` templates that only hold declarations
    const prefix = ".__MINIFY_LITERALS__{";
    try {
      const output = transform(`${prefix}${css}}`);
      if (!output.startsWith(prefix) || !output.endsWith("}")) {
        throw stylesheetError;
      }
      minified = output.slice(prefix.length, -1);
    } catch {
      warn(stylesheetError);
      return raw;
    }
  }
  return escapeTemplateText(minified);
};

module.exports = function minifyTemplateLiteralsLoader(source, map, meta) {
  const callback = this.async();
  const { browserslistEnv } = this.getOptions();

  initLoader(browserslistEnv)
    .then(
      ({
        minifyHTMLLiterals,
        transformCSS,
        lightningcssTargets,
        lightningcssInclude,
      }) => {
        const cssOptions = {
          targets: lightningcssTargets,
          include: lightningcssInclude,
        };
        return minifyHTMLLiterals(source, {
          fileName: this.resourcePath,
          // minify-literals swaps a function here for its default options when
          // it minifies CSS inside html`` templates, so pass the options too.
          html: { ...htmlOptions, minifyCSS: cssOptions },
          css: minifyCSSTemplate(transformCSS, cssOptions, (error) =>
            this.emitWarning(error)
          ),
        });
      }
    )
    .then((result) => {
      if (!result) {
        // No tagged templates changed; pass through untouched (incl. incoming map).
        callback(null, source, map, meta);
        return;
      }
      // minify-literals builds its map from `source` alone, so `result.map`
      // describes minified output -> this loader's input (the swc output), not
      // the original file. Compose it over the incoming map (swc output ->
      // original source) so the map handed downstream still points at the
      // original source; otherwise every minified file's source map is wrong.
      const outMap =
        map && result.map
          ? remapping([result.map, map], () => null)
          : (result.map ?? map);
      callback(null, result.code, outMap, meta);
    })
    .catch(callback);
};
