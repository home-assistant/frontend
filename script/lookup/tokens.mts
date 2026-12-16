#!/usr/bin/env node
/**
 * Look up Home Assistant CSS custom properties defined under `src/resources/theme/`
 * without opening all 12 theme files or tracing `var()` chains manually.
 *
 * Scans `export const ... = css\`...\`` blocks across `src/resources/theme/**\/*.ts`,
 * tracking `light`, `dark`, and `reduced-motion` contexts, nearest section comments,
 * trailing notes, resolved `var()` chains (with cycle detection), and in-theme
 * references.
 *
 * Commands:
 *   node script/lookup/tokens.mts get <token>
 *   node script/lookup/tokens.mts search <query> [--value] [--prefix <p>] [--limit N]
 *   node script/lookup/tokens.mts groups
 */
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  fail,
  findRepoRoot,
  isMain,
  out,
  parsePositiveInt,
} from "./shared.mts";

const THEME_DIR = "src/resources/theme";
// A var() whose fallback may hold one level of parentheses, like rgba().

const VAR = /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*?))?\s*\)/g;

// Runtime cascade order from src/resources/theme/theme.ts, color/index.ts, and
// apply_themes_on_element.ts (later definitions override earlier ones).
const EXPORT_CASCADE_ORDER = new Map(
  [
    "coreStyles",
    "mainStyles",
    "typographyStyles",
    "semanticStyles",
    "coreColorStyles",
    "semanticColorStyles",
    "colorStyles",
    "waColorStyles",
    "waMainStyles",
    "animationStyles",
    "darkSemanticStyles",
    "darkColorStyles",
    "darkSemanticColorStyles",
  ].map((name, idx) => [name, idx])
);

const TOKEN_CONTEXTS: readonly TokenContext[] = [
  "light",
  "dark",
  "reduced-motion",
];

export type TokenContext = "light" | "dark" | "reduced-motion";

export interface TokenDefinition {
  name: string;
  value: string;
  file: string;
  line: number;
  exportName: string;
  context: TokenContext;
  section: string;
  note: string;
}

export interface TokenIndex {
  definitions: TokenDefinition[];
  byName: Map<string, TokenDefinition[]>;
}

export function parseThemeFile(text: string, file: string): TokenDefinition[] {
  const definitions: TokenDefinition[] = [];
  let exportName: string | undefined;
  let section = "";
  let depth = 0;
  let motionDepth = -1;
  text.split("\n").forEach((line, index) => {
    const start = line.match(/^export const (\w+) = css`/);

    if (start || /^\s*`/.test(line)) {
      [exportName, section, depth, motionDepth] = [start?.[1], "", 0, -1];

      return;
    }

    if (!exportName) {
      return;
    }

    section = line.match(/^\s*\/\*\s*(.*?)\s*\*\/\s*$/)?.[1] ?? section;

    if (/@media[^{]*prefers-reduced-motion/.test(line)) {
      motionDepth = depth;
    }

    const decl = line.match(
      /^\s*(--[\w-]+)\s*:\s*(.*?)\s*;\s*(?:\/\*\s*(.*?)\s*\*\/)?\s*$/
    );

    if (decl) {
      const dark = /^dark/i.test(exportName);
      definitions.push({
        name: decl[1],
        value: decl[2],
        file,
        line: index + 1,
        exportName,
        context: motionDepth >= 0 ? "reduced-motion" : dark ? "dark" : "light",
        section,
        note: decl[3] ?? "",
      });
    }

    const delta = line.split("{").length - line.split("}").length;

    if (delta) {
      depth += delta;
      section = "";
    }

    if (depth <= motionDepth) {
      motionDepth = -1;
    }
  });

  return definitions;
}

export function resolveCssVar(
  value: string,
  lookup: (name: string) => string | undefined,
  seen: ReadonlySet<string> = new Set()
): string {
  const resolved = value.replace(VAR, (match, name: string, fallback) => {
    if (seen.has(name)) {
      return `<cycle ${name}>`;
    }

    const raw = lookup(name);

    if (raw !== undefined) {
      return resolveCssVar(raw, lookup, new Set([...seen, name]));
    }

    return fallback !== undefined
      ? resolveCssVar(fallback, lookup, seen)
      : match;
  });
  // A second pass resolves a var() whose fallback nested deeper than VAR allows.

  return resolved !== value && resolved.includes("var(")
    ? resolveCssVar(resolved, lookup, seen)
    : resolved;
}

export function loadTokens(root: string): TokenIndex {
  const definitions = globSync(`${THEME_DIR}/**/*.ts`, { cwd: root })
    .sort()
    .flatMap((file) =>
      parseThemeFile(readFileSync(join(root, file), "utf8"), file)
    )
    .sort(
      (a, b) =>
        (EXPORT_CASCADE_ORDER.get(a.exportName) ?? Number.MAX_SAFE_INTEGER) -
        (EXPORT_CASCADE_ORDER.get(b.exportName) ?? Number.MAX_SAFE_INTEGER)
    );

  const byName = new Map<string, TokenDefinition[]>();

  for (const def of definitions) {
    byName.set(def.name, [...(byName.get(def.name) ?? []), def]);
  }

  return { definitions, byName };
}

const lastMatch = <T,>(
  items: readonly T[],
  predicate: (item: T) => boolean
): T | undefined => {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) {
      return items[i];
    }
  }

  return undefined;
};

const visibleDef = (defs: readonly TokenDefinition[], context: TokenContext) =>
  lastMatch(defs, (d) => d.context === context) ??
  lastMatch(defs, (d) => d.context === "light");

const lookupFor =
  (index: TokenIndex, context: TokenContext) => (name: string) =>
    visibleDef(index.byName.get(name) ?? [], context)?.value;

const resolveDef = (index: TokenIndex, def: TokenDefinition) =>
  resolveCssVar(def.value, lookupFor(index, def.context));

const normalise = (token: string) => `--${token.replace(/^-+/, "")}`;
const where = (def: TokenDefinition) => `${def.file}:${def.line}`;

const contextsOf = (defs: TokenDefinition[]) =>
  [...new Set(defs.map((d) => d.context))].join(", ");

function cmdGet(args: string[], index: TokenIndex): void {
  const name = normalise(args[0] ?? fail("Usage: tokens.mts get <token>"));
  const defs = index.byName.get(name);

  if (!defs) {
    const close = [...index.byName.keys()].filter((n) =>
      n.includes(name.slice(2))
    );

    fail(
      `No theme token ${name}. Similar: ${close.slice(0, 10).join(", ") || "none"}`
    );
  }

  out(name);

  for (const def of defs) {
    const details = [
      def.exportName,
      def.section && `"${def.section}"`,
      def.note,
    ];

    out(
      `  ${def.context}: ${def.value} | ${where(def)} (${details.filter(Boolean).join(", ")})`
    );
  }

  const directContexts = new Set(defs.map((d) => d.context));

  const resolveContext = (context: TokenContext) => {
    const chain: string[] = [];
    const lookup = lookupFor(index, context);

    const resolved = resolveCssVar(`var(${name})`, (n) => {
      chain.push(n);

      return lookup(n);
    });

    return { resolved, chain };
  };

  const lightResult = directContexts.has("light")
    ? resolveContext("light")
    : undefined;

  for (const context of TOKEN_CONTEXTS) {
    if (context === "light" && !lightResult) {
      continue;
    }

    const result =
      context === "light" && lightResult
        ? lightResult
        : resolveContext(context);

    if (
      context !== "light" &&
      !directContexts.has(context) &&
      (!lightResult || result.resolved === lightResult.resolved)
    ) {
      continue;
    }

    const via =
      result.chain.length > 1 ? ` (via ${result.chain.join(" -> ")})` : "";

    out(`  resolved ${context}: ${result.resolved}${via}`);
  }

  const pattern = new RegExp(`var\\(\\s*${name}\\s*[,)]`);
  const refs = index.definitions.filter((d) => pattern.test(d.value));

  if (refs.length) {
    out(`  referenced by (${refs.length}):`);
    refs
      .slice(0, 20)
      .forEach((r) => out(`    ${r.name} [${r.context}] ${where(r)}`));
  }
}

function cmdSearch(args: string[], index: TokenIndex): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      value: { type: "boolean" },
      prefix: { type: "string" },
      limit: { type: "string" },
    },
  });

  const limit = parsePositiveInt(values.limit, 40);
  const query = positionals.join(" ").trim().toLowerCase();

  if (!query && !values.prefix) {
    fail(
      "Usage: tokens.mts search <query> [--value] [--prefix <p>] [--limit N]"
    );
  }

  const prefix = normalise(values.prefix ?? "");
  const terms = query.split(/\s+/).map((t) => t.replace(/^-+/, ""));

  const matches = [...index.byName].flatMap(([name, defs]) => {
    if (!name.startsWith(prefix)) {
      return [];
    }

    if (values.value) {
      const hits = TOKEN_CONTEXTS.flatMap((context) => {
        const def = visibleDef(defs, context);

        if (!def) {
          return [];
        }

        const resolved = resolveCssVar(def.value, lookupFor(index, context));

        return `${def.value}\n${resolved}`.toLowerCase().includes(query)
          ? [{ context, def, resolved }]
          : [];
      });

      return hits.length
        ? [
            {
              name,
              defs,
              def: hits[0].def,
              resolved: hits[0].resolved,
              matched: hits.map((h) => h.context).join(", "),
            },
          ]
        : [];
    }

    if (!terms.every((t) => name.includes(t))) {
      return [];
    }

    const def = visibleDef(defs, "light") ?? defs[defs.length - 1];

    return [{ name, defs, def, resolved: resolveDef(index, def), matched: "" }];
  });

  out(
    `Matches: ${matches.length} (showing ${Math.min(matches.length, limit)})`
  );

  for (const { name, defs, def, resolved, matched } of matches.slice(
    0,
    limit
  )) {
    const arrow = resolved !== def.value ? ` => ${resolved}` : "";
    out(
      `${name}: ${def.value}${arrow} | ${where(def)} [${contextsOf(defs)}]${matched ? ` (matched ${matched})` : ""}`
    );
  }
}

function cmdGroups(_args: string[], index: TokenIndex): void {
  const files = [...new Set(index.definitions.map((d) => d.file))];

  for (const file of files) {
    const defs = index.definitions.filter((d) => d.file === file);
    const prefixes = new Map<string, number>();

    for (const { name } of defs) {
      const prefix = name.slice(2).split("-").slice(0, 2).join("-");
      prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
    }

    const top = [...prefixes].sort((a, b) => b[1] - a[1]).slice(0, 8);
    out(`${file}: ${defs.length} tokens [${contextsOf(defs)}]`);
    out(`  ${top.map(([p, n]) => `${p} (${n})`).join(", ")}`);
  }
}

const USAGE = `Usage: node script/lookup/tokens.mts <command> [options]

Commands:
  get <token>
      Light, dark and reduced-motion definitions, var() chain, resolved values and references.
  search <query> [--value] [--prefix <p>] [--limit N]
      Tokens whose name has every term, or with --value whose raw or resolved value matches.
  groups
      Token count, contexts and top prefixes per theme file.`;

const COMMANDS = new Map([
  ["get", cmdGet],
  ["search", cmdSearch],
  ["groups", cmdGroups],
]);

if (isMain(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);

  if (!cmd || cmd === "-h" || cmd === "--help") {
    out(USAGE);
    process.exit(cmd ? 0 : 1);
  }

  const command =
    COMMANDS.get(cmd) ?? fail(`Unknown command: ${cmd}\n\n${USAGE}`);

  command(args, loadTokens(findRepoRoot(THEME_DIR, import.meta.url)));
}
