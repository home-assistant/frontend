// Generates dist/custom-elements.json from the JSDoc of the hac elements, for
// editors and documentation tools. Only hac-*.ts files declare elements; the
// entry points just re-export them.

const forEachDeclaration = (customElementsManifest, callback) => {
  for (const module of customElementsManifest.modules) {
    for (const declaration of module.declarations ?? []) {
      callback(declaration);
    }
  }
};

// The analyzer leaves the readme empty. Paths in the manifest are relative to
// the package root, like the module paths.
const packageReadme = () => ({
  name: "package-readme",
  packageLinkPhase({ customElementsManifest }) {
    customElementsManifest.readme = "README.md";
  },
});

// Elements are documented with @summary, which the analyzer only puts into
// `summary`. Most tools show `description`, so fall back to the summary.
const summaryAsDescription = () => ({
  name: "summary-as-description",
  packageLinkPhase({ customElementsManifest }) {
    forEachDeclaration(customElementsManifest, (declaration) => {
      if (!declaration.description && declaration.summary) {
        declaration.description = declaration.summary;
      }
    });
  },
});

// Private and protected members are internal, so keep them out of the
// documented API.
const publicApiOnly = () => ({
  name: "public-api-only",
  packageLinkPhase({ customElementsManifest }) {
    forEachDeclaration(customElementsManifest, (declaration) => {
      declaration.members = declaration.members?.filter(
        (member) => !member.privacy || member.privacy === "public"
      );
      // Events dispatched with a computed name, like the popup base's, have no
      // name here; the element documents them with @fires instead
      declaration.events = declaration.events?.filter((event) => event.name);
    });
  },
});

// Only elements and their base classes are documented. Module constants like
// TAG_NAME are internal, as no entry point exports them.
const classesOnly = () => ({
  name: "classes-only",
  packageLinkPhase({ customElementsManifest }) {
    for (const module of customElementsManifest.modules) {
      module.declarations = module.declarations?.filter(
        (declaration) => declaration.kind === "class"
      );
      const names = new Set(module.declarations?.map(({ name }) => name));
      module.exports = module.exports?.filter((entry) =>
        names.has(entry.declaration.name)
      );
    }
  },
});

const distPaths = () => {
  const toDist = (value) => value.replace(/^src\/(.+)\.ts$/, "dist/$1.js");
  const rewrite = (node) => {
    if (Array.isArray(node)) {
      node.forEach(rewrite);
      return;
    }
    if (!node || typeof node !== "object") {
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if ((key === "path" || key === "module") && typeof value === "string") {
        node[key] = toDist(value);
      } else {
        rewrite(value);
      }
    }
  };
  return {
    name: "dist-paths",
    packageLinkPhase({ customElementsManifest }) {
      rewrite(customElementsManifest.modules);
    },
  };
};

export default {
  // Base classes are analyzed too, so elements list the members they inherit
  globs: [
    "src/components/**/hac-*.ts",
    "src/utils/field/field-base.ts",
    "src/utils/field/form-field-base.ts",
    "src/utils/field/segmented-field-base.ts",
    "src/utils/field/text-field-base.ts",
    "src/utils/popup/*.ts",
  ],
  outdir: "dist",
  litelement: true,
  plugins: [
    packageReadme(),
    summaryAsDescription(),
    publicApiOnly(),
    classesOnly(),
    distPaths(),
  ],
};
