#!/usr/bin/env node
/**
 * Query installed component manifests and Material Design Icon metadata instead
 * of grepping multi-megabyte JSON files in `node_modules/` or `build/`.
 *
 * Reads:
 * - Web Awesome CEM: `node_modules/@home-assistant/webawesome/dist/custom-elements.json`
 * - `@home-assistant/components` CEM: `packages/components/dist/custom-elements.json`
 *   (falls back to `packages/components/src/` and warns when missing or stale)
 * - MDI icons: `node_modules/@mdi/svg/meta.json` (fallback: `build/mdi/iconList.json`)
 *   plus `build-scripts/removedIcons.json` for legacy kept icons.
 *
 * Commands:
 *   node script/lookup/manifests.mts wa [tag-or-query] [--list] [--limit N]
 *   node script/lookup/manifests.mts hac [tag-or-query] [--list] [--limit N]
 *   node script/lookup/manifests.mts icon <query> [--limit N]
 */
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import {
  fail,
  findRepoRoot,
  isMain,
  out,
  parsePositiveInt,
} from "./shared.mts";

const WA_MANIFEST =
  "node_modules/@home-assistant/webawesome/dist/custom-elements.json";

const HAC_MANIFEST = "packages/components/dist/custom-elements.json";
const HAC_SOURCES = "packages/components/src";
const HAC_BUILD = "pnpm --filter @home-assistant/components build";
const MDI_META = "node_modules/@mdi/svg/meta.json";
const MDI_ICON_LIST = "build/mdi/iconList.json";
const REMOVED_ICONS = "build-scripts/removedIcons.json";

interface ApiItem {
  name: string;
  kind?: string;
  description?: string;
  type?: { text: string };
  default?: string;
  attribute?: string;
  fieldName?: string;
  privacy?: string;
  static?: boolean;
  deprecated?: string | boolean;
  parameters?: ApiItem[];
  return?: { type?: { text: string } };
}

export interface ElementInfo {
  tagName: string;
  name: string;
  module: string;
  summary?: string;
  description?: string;
  documentation?: string;
  attributes?: ApiItem[];
  members?: ApiItem[];
  events?: ApiItem[];
  slots?: ApiItem[];
  cssParts?: ApiItem[];
  cssProperties?: ApiItem[];
  cssStates?: ApiItem[];
}

export interface IconEntry {
  name: string;
  aliases: string[];
  tags: string[];
  deprecated?: boolean;
  removed?: boolean;
}

export function loadElements(manifestPath: string): ElementInfo[] {
  const { modules } = JSON.parse(readFileSync(manifestPath, "utf8"));

  return modules
    .flatMap((mod) =>
      (mod.declarations ?? []).map((decl) => ({ ...decl, module: mod.path }))
    )
    .filter((decl) => decl.tagName)
    .sort((a, b) => a.tagName.localeCompare(b.tagName));
}

export const toMdiCamel = (name: string): string =>
  `mdi${name.replace(/(?:^|-)(\w)/g, (_, ch: string) => ch.toUpperCase())}`;

export function searchIcons(icons: IconEntry[], query: string): IconEntry[] {
  const cleaned = query.trim().replace(/^mdi:/i, "");

  const normalized = /^mdi[A-Z0-9]/.test(cleaned)
    ? cleaned
        .slice(3)
        .replace(/([a-z])([A-Z0-9])/g, "$1-$2")
        .replace(/([0-9])([A-Z])/g, "$1-$2")
        .toLowerCase()
    : cleaned.toLowerCase();

  const terms = normalized.split(/[\s-]+/).filter(Boolean);

  const rank = (icon: IconEntry): number => {
    if (
      icon.name === normalized ||
      toMdiCamel(icon.name).toLowerCase() === cleaned.toLowerCase() ||
      icon.aliases.some((alias) => alias.toLowerCase() === normalized)
    ) {
      return 0;
    }

    const scopes = [
      icon.name,
      [icon.name, ...icon.aliases].join(" ").toLowerCase(),
      [icon.name, ...icon.aliases, ...icon.tags].join(" ").toLowerCase(),
    ];

    const scope = scopes.findIndex((hay) =>
      terms.every((t) => hay.includes(t))
    );

    return icon.name.startsWith(normalized) ? 1 : scope < 0 ? -1 : scope + 2;
  };

  return icons
    .flatMap((icon) => {
      const score = rank(icon);

      return score < 0 ? [] : [{ icon, score }];
    })
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.icon.name.length - b.icon.name.length ||
        a.icon.name.localeCompare(b.icon.name)
    )
    .map(({ icon }) => icon);
}

function loadIcons(root: string): IconEntry[] {
  const read = (rel: string) =>
    existsSync(join(root, rel))
      ? JSON.parse(readFileSync(join(root, rel), "utf8"))
      : undefined;

  const meta = read(MDI_META);

  const icons: IconEntry[] = meta
    ? meta.map(({ name, aliases, tags, deprecated }) => ({
        name,
        aliases,
        tags,
        deprecated,
      }))
    : (
        read(MDI_ICON_LIST) ?? fail(`Missing ${MDI_META}; run pnpm install.`)
      ).map(({ name, keywords }) => ({
        name,
        aliases: keywords ?? [],
        tags: [],
      }));

  const known = new Set(icons.map((i) => i.name));

  for (const { name } of read(REMOVED_ICONS) ?? []) {
    if (!known.has(name)) {
      icons.push({ name, aliases: [], tags: [], removed: true });
    }
  }

  return icons;
}

const oneLine = (text = "") => text.replace(/\s+/g, " ").trim();
const typed = (item: ApiItem) => (item.type ? `: ${item.type.text}` : "");

const isPublic = (m: ApiItem) =>
  (m.privacy ?? "public") === "public" && !m.static;

function printElement(el: ElementInfo): void {
  out(`<${el.tagName}> ${el.name} | ${el.module}`);

  for (const text of new Set([oneLine(el.summary), oneLine(el.description)])) {
    if (text) {
      out(`  ${text}`);
    }
  }

  if (el.documentation) {
    out(`  docs: ${el.documentation}`);
  }

  const members = el.members ?? [];

  const byAttribute = new Map(
    members
      .filter(
        (m): m is ApiItem & { attribute: string } =>
          Boolean(m.attribute) && isPublic(m)
      )
      .map((m) => [m.attribute, m])
  );

  const attrNames = new Set((el.attributes ?? []).map((a) => a.name));

  const attributeSignature = (a: ApiItem) => {
    const propName = a.fieldName ?? byAttribute.get(a.name)?.name;
    const prop = propName && propName !== a.name ? ` (prop: ${propName})` : "";

    return `${a.name}${prop}${typed(a)}`;
  };

  const sections: [string, ApiItem[] | undefined, (i: ApiItem) => string][] = [
    ["attributes", el.attributes, attributeSignature],
    [
      "properties",
      members.filter(
        (m) =>
          m.kind === "field" &&
          !(m.attribute && attrNames.has(m.attribute)) &&
          isPublic(m)
      ),
      (m) => `${m.name}${typed(m)}`,
    ],
    [
      "methods",
      members.filter((m) => m.kind === "method" && isPublic(m)),
      (m) =>
        `${m.name}(${(m.parameters ?? []).map((p) => `${p.name}${typed(p)}`).join(", ")})${m.return?.type ? `: ${m.return.type.text}` : ""}`,
    ],
    ["events", el.events, (e) => e.name],
    ["slots", el.slots, (s) => s.name || "(default)"],
    ["css parts", el.cssParts, (p) => p.name],
    ["css properties", el.cssProperties, (p) => p.name],
    ["css states", el.cssStates, (s) => s.name],
  ];

  for (const [title, items = [], signature] of sections) {
    if (items.length) {
      out(`${title} (${items.length}):`);
    }

    for (const item of items) {
      const head = [
        signature(item),
        item.default !== undefined ? `= ${item.default}` : "",
        item.deprecated ? "[deprecated]" : "",
      ];

      const doc = item.description ? item : byAttribute.get(item.name);
      const text = oneLine(doc?.description);
      out(`  ${head.filter(Boolean).join(" ")}${text ? ` - ${text}` : ""}`);
    }
  }
}

function cmdElements(
  args: string[],
  elements: ElementInfo[],
  prefix: string,
  sourceOnly = new Map<string, string>()
): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { list: { type: "boolean" }, limit: { type: "string" } },
  });

  const query = values.list ? "" : positionals.join(" ").trim().toLowerCase();

  const rows = [
    ...elements.map((el) => [el.tagName, `${el.name} ${oneLine(el.summary)}`]),
    ...[...sourceOnly].map(([tag, file]) => [tag, `${file} (not built yet)`]),
  ];

  const exact = rows.filter(([tag]) =>
    [query, `${prefix}${query}`].includes(tag)
  );

  const matches = exact.length
    ? exact
    : rows.filter((row) =>
        query.split(/\s+/).every((t) => row.join(" ").toLowerCase().includes(t))
      );

  if (matches.length === 1 && query) {
    const [tag, text] = matches[0];
    const el = elements.find((e) => e.tagName === tag);

    if (el) {
      printElement(el);
    } else {
      out(`<${tag}> | ${text}; run ${HAC_BUILD}`);
    }

    return;
  }

  const limit = parsePositiveInt(values.limit, query ? 20 : matches.length);
  out(
    `Elements: ${matches.length} (showing ${Math.min(matches.length, limit)})`
  );
  matches.slice(0, limit).forEach((row) => out(row.join(" | ")));
}

function cmdWa(args: string[], root: string): void {
  if (!existsSync(join(root, WA_MANIFEST))) {
    fail(`Missing ${WA_MANIFEST}; run pnpm install.`);
  }

  cmdElements(args, loadElements(join(root, WA_MANIFEST)), "wa-");
}

function cmdHac(args: string[], root: string): void {
  const manifest = join(root, HAC_MANIFEST);
  const builtAt = existsSync(manifest) ? statSync(manifest).mtimeMs : 0;
  const elements = builtAt ? loadElements(manifest) : [];
  const built = new Set(elements.map((el) => el.tagName));
  const sources = globSync(`${HAC_SOURCES}/**/*.ts`, { cwd: root }).sort();

  const sourceOnly = new Map(
    sources
      .filter((file) => /^hac-.*\.ts$/.test(basename(file)))
      .map((file) => [basename(file, ".ts"), file] as const)
      .filter(([tag]) => !built.has(tag))
  );

  const stale = sources.some((f) => statSync(join(root, f)).mtimeMs > builtAt);

  if (!builtAt || stale || sourceOnly.size) {
    const state = builtAt ? "is out of date" : "is missing";
    out(`Note: ${HAC_MANIFEST} ${state}; run ${HAC_BUILD} to regenerate it.`);
  }

  cmdElements(args, elements, "hac-", sourceOnly);
}

function cmdIcon(args: string[], root: string): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { limit: { type: "string" } },
  });

  const limit = parsePositiveInt(values.limit, 30);
  const query = positionals.join(" ").trim();

  if (!query) {
    fail("Usage: manifests.mts icon <query> [--limit N]");
  }

  const matches = searchIcons(loadIcons(root), query);
  out(`Icons: ${matches.length} (showing ${Math.min(matches.length, limit)})`);

  for (const icon of matches.slice(0, limit)) {
    const details = [
      icon.removed
        ? "not in @mdi/js, kept by Home Assistant"
        : toMdiCamel(icon.name),
      icon.deprecated ? "deprecated" : "",
      icon.aliases.length ? `aliases: ${icon.aliases.join(", ")}` : "",
      icon.tags.length ? `tags: ${icon.tags.join(", ")}` : "",
    ];

    out(`mdi:${icon.name} | ${details.filter(Boolean).join(" | ")}`);
  }
}

const USAGE = `Usage: node script/lookup/manifests.mts <command> [options]

Commands:
  wa [tag-or-query] [--list] [--limit N]
      Web Awesome element API: attributes, properties, methods, events, slots, parts and CSS.
  hac [tag-or-query] [--list] [--limit N]
      @home-assistant/components element API, from its built manifest.
  icon <query> [--limit N]
      MDI icons by name (mdi:name or mdiCamelCase), alias or tag, with the @mdi/js export.`;

const COMMANDS = new Map([
  ["wa", cmdWa],
  ["hac", cmdHac],
  ["icon", cmdIcon],
]);

if (isMain(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);

  if (!cmd || cmd === "-h" || cmd === "--help") {
    out(USAGE);
    process.exit(cmd ? 0 : 1);
  }

  const command =
    COMMANDS.get(cmd) ?? fail(`Unknown command: ${cmd}\n\n${USAGE}`);

  command(args, findRepoRoot(HAC_SOURCES, import.meta.url));
}
