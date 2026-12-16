#!/usr/bin/env node
/**
 * Look up and audit Home Assistant frontend translations without reading or
 * grepping the 16k-line nested `src/translations/en.json` file in chunks.
 *
 * Reads `src/translations/en.json`, `src/common/translations/name-placeholders.ts`,
 * and `.ts` files under `src/`, `cast/`, `demo/`, `gallery/`, and `landing-page/`.
 * Uses TypeScript's JSON/TS AST (`ts.parseJsonText`, `ts.createSourceFile`) for
 * exact line numbers and `localize()` call parsing, and `IntlMessageFormat.getAst()`
 * so placeholder extraction matches Home Assistant's runtime parser.
 *
 * Commands:
 *   node script/lookup/translations.mts get <key|prefix> [--limit N]
 *   node script/lookup/translations.mts search <query> [--keys-only|--values-only] [--prefix <p>] [--limit N]
 *   node script/lookup/translations.mts where <new.dotted.key>
 *   node script/lookup/translations.mts refs <dotted.key> [--limit N]
 *   node script/lookup/translations.mts check-diff [base] [--fail-on-findings]
 *
 * Caveats:
 * - Backend-loaded keys (`component.*`) are skipped in missing-key checks.
 * - Placeholders in `NAME_PLACEHOLDERS` are treated as auto-supplied.
 */
import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { IntlMessageFormat } from "intl-messageformat";
import ts from "typescript";
import { NAME_PLACEHOLDERS } from "../../src/common/translations/name-placeholders.ts";
import {
  fail,
  findRepoRoot,
  gitDiffUnified,
  isMain,
  listUntracked,
  out,
  parsePositiveInt,
  parseUnifiedDiff,
  resolveDiffBase,
  runGit,
} from "./shared.mts";

const EN_JSON_REL = "src/translations/en.json";
const CODE_ROOTS = ["src", "cast", "demo", "gallery", "landing-page"];
const LANDING_PAGE_NS = "landing-page";
const LANDING_PAGE_PREFIX = `${LANDING_PAGE_NS}.`;

const isLandingPageFile = (relPath: string) =>
  relPath.startsWith("landing-page/");

const normalizeCallKey = (
  relPath: string,
  key: string,
  parsed: ParsedEnJson
): string =>
  isLandingPageFile(relPath) &&
  !parsed.leaves.has(key) &&
  !parsed.topNamespaces.has(key.split(".")[0])
    ? `${LANDING_PAGE_PREFIX}${key}`
    : key;

export interface LineFilter {
  addedRanges: [number, number][];
  deletedSeams?: number[];
}

const DOMAIN_NS = new Set([
  "state",
  "state_badge",
  "panel",
  "groups",
  "config_entry",
]);

const KEY_REF_RE = /\[%key:([^%]+)%\]/g;
const AUTO_PLACEHOLDERS = new Set(Object.keys(NAME_PLACEHOLDERS));

export interface EnLeaf {
  value: string;
  line: number;
}

export interface EnObject {
  startLine: number;
  endLine: number;
  children: string[];
}

export interface ParsedEnJson {
  leaves: Map<string, EnLeaf>;
  objects: Map<string, EnObject>;
  backrefs: Map<string, string[]>;
  topNamespaces: Set<string>;
}

export interface ResolvedValue {
  resolved: string;
  brokenRefs: string[];
}

export interface LocalizeCall {
  line: number;
  staticKey?: string;
  templateParts?: ({ literal: string } | { dynamic: true })[];
  rawKey: string;
  argCount: number;
  passedKeys: string[] | null;
}

interface DynamicPattern {
  re?: RegExp;
  prefix: string;
  specificity: number;
  file: string;
  line: number;
  snippet: string;
}

export interface TsIndex {
  corpus: { relPath: string; content: string }[];
  dynamicTemplates: DynamicPattern[];
  dynamicPrefixes: DynamicPattern[];
}

export function parseEnJson(text: string): ParsedEnJson {
  const sf = ts.parseJsonText(EN_JSON_REL, text);
  const leaves = new Map<string, EnLeaf>();
  const objects = new Map<string, EnObject>();
  const backrefs = new Map<string, string[]>();
  const topNamespaces = new Set<string>();

  const lineOf = (pos: number) =>
    sf.getLineAndCharacterOfPosition(pos).line + 1;

  const walkObj = (
    node: ts.ObjectLiteralExpression,
    prefix: string,
    startLine: number
  ): void => {
    const children: string[] = [];

    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop)) {
        continue;
      }

      const key = ts.isStringLiteral(prop.name)
        ? prop.name.text
        : prop.name.getText(sf);

      const path = prefix ? `${prefix}.${key}` : key;
      const propLine = lineOf(prop.name.getStart(sf));
      children.push(key);

      if (!prefix) {
        topNamespaces.add(key);
      }

      if (ts.isObjectLiteralExpression(prop.initializer)) {
        walkObj(prop.initializer, path, propLine);
      } else if (ts.isStringLiteral(prop.initializer)) {
        const value = prop.initializer.text;
        leaves.set(path, { value, line: propLine });

        for (const match of value.matchAll(KEY_REF_RE)) {
          const target = match[1].split("::").join(".");
          backrefs.set(target, [...(backrefs.get(target) ?? []), path]);
        }
      }
    }

    objects.set(prefix, {
      startLine,
      endLine: lineOf(node.getEnd() - 1),
      children,
    });
  };

  const rootExpr = sf.statements[0]?.expression;

  if (rootExpr && ts.isObjectLiteralExpression(rootExpr)) {
    walkObj(rootExpr, "", 1);
  }

  return { leaves, objects, backrefs, topNamespaces };
}

export function resolveLokaliseValue(
  value: string,
  leaves: Map<string, EnLeaf>,
  seen = new Set<string>()
): ResolvedValue {
  const brokenRefs: string[] = [];

  if (!value.includes("[%key:")) {
    return { resolved: value, brokenRefs };
  }

  const resolved = value.replace(KEY_REF_RE, (full, rawRef: string) => {
    const targetKey = rawRef.split("::").join(".");

    if (seen.has(targetKey)) {
      brokenRefs.push(`${rawRef} (circular)`);

      return full;
    }

    const target = leaves.get(targetKey);

    if (!target) {
      brokenRefs.push(rawRef);

      return full;
    }

    const inner = resolveLokaliseValue(
      target.value,
      leaves,
      new Set([...seen, targetKey])
    );

    brokenRefs.push(...inner.brokenRefs);

    return inner.resolved;
  });

  return { resolved, brokenRefs };
}

export function extractPlaceholders(message: string): string[] {
  if (!message.includes("{")) {
    return [];
  }

  const names = new Set<string>();

  const visit = (nodes: ReturnType<IntlMessageFormat["getAst"]>): void => {
    for (const node of nodes) {
      if (node.type >= 1 && node.type <= 6 && "value" in node) {
        names.add(node.value);
      }

      if ("options" in node && node.options) {
        for (const opt of Object.values(node.options)) {
          visit(opt.value);
        }
      }

      if ("children" in node && node.children) {
        visit(node.children);
      }
    }
  };

  visit(new IntlMessageFormat(message, "en").getAst());

  return [...names].sort();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lineAt = (s: string, idx: number) => s.slice(0, idx).split("\n").length;

const snippetAt = (s: string, idx: number) => {
  const start = s.lastIndexOf("\n", idx - 1) + 1;
  const end = s.indexOf("\n", idx);

  return s
    .slice(start, end === -1 ? s.length : end)
    .trim()
    .slice(0, 120);
};

export function loadTsIndex(
  root: string,
  topNamespaces: Set<string>,
  landingNamespaces = new Set<string>()
): TsIndex {
  const relFiles = globSync(
    CODE_ROOTS.map((d) => `${d}/**/*.ts`),
    {
      cwd: root,
      exclude: [
        "**/node_modules/**",
        "**/build/**",
        "**/dist/**",
        "**/coverage/**",
      ],
    }
  ).sort();

  const buildPatterns = (namespaces: Set<string>) => {
    const nsAlt = [...namespaces].map(escapeRe).join("|");

    return {
      tplRe: new RegExp(
        "`((?:" + nsAlt + ")\\.[a-zA-Z0-9_.-]*\\$\\{[^`\\n]{1,180})`",
        "g"
      ),
      dotRe: new RegExp(
        "[\"']((?:" +
          nsAlt +
          ")\\.[a-zA-Z0-9_-]+(?:\\.[a-zA-Z0-9_-]+)+\\.)[\"']",
        "g"
      ),
    };
  };

  const { tplRe, dotRe } = buildPatterns(topNamespaces);

  const landingPatterns = landingNamespaces.size
    ? buildPatterns(landingNamespaces)
    : undefined;

  const broad = new Set([
    "ui.panel.",
    "ui.components.",
    "ui.dialogs.",
    "ui.card.",
    "ui.common.",
  ]);

  const corpus: { relPath: string; content: string }[] = [];
  const dynamicTemplates: DynamicPattern[] = [];
  const dynamicPrefixes: DynamicPattern[] = [];

  const collectDynamic = (
    file: string,
    content: string,
    patterns: { tplRe: RegExp; dotRe: RegExp },
    keyPrefix: string
  ) => {
    for (const m of content.matchAll(patterns.tplRe)) {
      if (/\$\{\s*(?:string|number|boolean)\s*\}/.test(m[1])) {
        continue;
      }

      const chunks = m[1].split(/\$\{[^}]+\}/);
      chunks[0] = `${keyPrefix}${chunks[0]}`;
      dynamicTemplates.push({
        re: new RegExp(`^${chunks.map(escapeRe).join("[^\\s]+")}$`),
        prefix: chunks[0],
        specificity: chunks.reduce((sum, c) => sum + c.length, 0),
        file,
        line: lineAt(content, m.index),
        snippet: snippetAt(content, m.index),
      });
    }

    for (const m of content.matchAll(patterns.dotRe)) {
      const normalized = `${keyPrefix}${m[1]}`;

      if (!broad.has(normalized)) {
        dynamicPrefixes.push({
          prefix: normalized,
          specificity: normalized.length,
          file,
          line: lineAt(content, m.index),
          snippet: snippetAt(content, m.index),
        });
      }
    }
  };

  for (const relPath of relFiles) {
    const file = relPath.replaceAll("\\", "/");
    const content = readFileSync(join(root, relPath), "utf8");
    corpus.push({ relPath: file, content });

    if (file === "src/common/translations/localize.ts") {
      continue;
    }

    collectDynamic(file, content, { tplRe, dotRe }, "");

    if (landingPatterns && isLandingPageFile(file)) {
      collectDynamic(file, content, landingPatterns, LANDING_PAGE_PREFIX);
    }
  }

  return { corpus, dynamicTemplates, dynamicPrefixes };
}

export function findKeyReferences(
  key: string,
  tsIndex: TsIndex,
  backrefs: Map<string, string[]>,
  maxMatches = 20
) {
  const staticMatches: { file: string; line: number; snippet: string }[] = [];
  const dynamicMatches: DynamicPattern[] = [];
  const staticRe = new RegExp(`["'\`]${escapeRe(key)}["'\`]`, "g");

  const landingShort = key.startsWith(LANDING_PAGE_PREFIX)
    ? key.slice(LANDING_PAGE_PREFIX.length)
    : undefined;

  const landingStaticRe = landingShort
    ? new RegExp(`["'\`]${escapeRe(landingShort)}["'\`]`, "g")
    : undefined;

  const seenStatic = new Set<string>();

  for (const { relPath, content } of tsIndex.corpus) {
    if (relPath === "src/common/translations/localize.ts") {
      continue;
    }

    const checks: [string, RegExp][] = [];

    if (content.includes(key)) {
      checks.push([key, staticRe]);
    }

    if (
      landingShort &&
      landingStaticRe &&
      isLandingPageFile(relPath) &&
      content.includes(landingShort)
    ) {
      checks.push([landingShort, landingStaticRe]);
    }

    for (const [, re] of checks) {
      for (const m of content.matchAll(re)) {
        const line = lineAt(content, m.index);
        const id = `${relPath}:${line}:${m.index}`;

        if (!seenStatic.has(id)) {
          seenStatic.add(id);
          staticMatches.push({
            file: relPath,
            line,
            snippet: snippetAt(content, m.index),
          });
        }

        if (staticMatches.length >= maxMatches) {
          break;
        }
      }

      if (staticMatches.length >= maxMatches) {
        break;
      }
    }

    if (staticMatches.length >= maxMatches) {
      break;
    }
  }

  if (!staticMatches.length) {
    const seen = new Set<string>();

    const add = (p: DynamicPattern, bonus: number) => {
      const id = `${p.file}:${p.line}`;

      if (!seen.has(id)) {
        seen.add(id);
        dynamicMatches.push({ ...p, specificity: p.specificity + bonus });
      }
    };

    for (const tpl of tsIndex.dynamicTemplates) {
      if (tpl.re?.test(key)) {
        add(tpl, 100);
      }
    }

    for (const pref of tsIndex.dynamicPrefixes) {
      if (key.startsWith(pref.prefix)) {
        add(pref, 0);
      }
    }

    dynamicMatches.sort((a, b) => b.specificity - a.specificity);
  }

  return {
    staticMatches,
    lokaliseRefs: backrefs.get(key) ?? [],
    dynamicMatches: dynamicMatches.slice(0, maxMatches),
    isBackendOrDomainNamespace: DOMAIN_NS.has(key.split(".")[0]),
  };
}

const unwrap = (expr: ts.Expression): ts.Expression =>
  ts.isAsExpression(expr) ||
  ts.isParenthesizedExpression(expr) ||
  ts.isNonNullExpression(expr)
    ? unwrap(expr.expression)
    : expr;

const isLocalizeCallee = (expr: ts.Expression): boolean => {
  const name = ts.isIdentifier(expr)
    ? expr.text
    : ts.isPropertyAccessExpression(expr)
      ? expr.name.text
      : "";

  return name === "localize" || name === "_localize";
};

function parsePassedKeys(args: ts.NodeArray<ts.Expression>): string[] | null {
  if (args.length === 2) {
    const obj = unwrap(args[1]);

    if (!ts.isObjectLiteralExpression(obj)) {
      return null;
    }

    const keys: string[] = [];

    for (const prop of obj.properties) {
      if (
        ts.isSpreadAssignment(prop) ||
        !prop.name ||
        ts.isComputedPropertyName(prop.name) ||
        (!ts.isIdentifier(prop.name) && !ts.isStringLiteral(prop.name))
      ) {
        return null;
      }

      keys.push(prop.name.text);
    }

    return keys;
  }

  if (args.length >= 3 && args.length % 2 === 1) {
    const keys: string[] = [];

    for (let i = 1; i < args.length; i += 2) {
      const node = unwrap(args[i]);

      if (!ts.isStringLiteral(node)) {
        return null;
      }

      keys.push(node.text);
    }

    return keys;
  }

  return null;
}

export function extractLocalizeCalls(
  filePath: string,
  content: string,
  filter: LineFilter | null
): LocalizeCall[] {
  if (!content.includes("localize")) {
    return [];
  }

  const sf = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    false
  );

  const calls: LocalizeCall[] = [];

  const overlaps = (startLine: number, endLine: number) =>
    !filter ||
    filter.addedRanges.some(([s, e]) => startLine <= e && endLine >= s) ||
    (filter.deletedSeams ?? []).some(
      (seam) => startLine <= seam && endLine >= seam + 1
    );

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      isLocalizeCallee(node.expression) &&
      node.arguments.length > 0
    ) {
      const startPos = node.getStart(sf);
      const startLine = sf.getLineAndCharacterOfPosition(startPos).line + 1;

      const endLine =
        sf.getLineAndCharacterOfPosition(Math.max(startPos, node.getEnd() - 1))
          .line + 1;

      if (overlaps(startLine, endLine)) {
        const keyNode = unwrap(node.arguments[0]);

        const staticKey =
          ts.isStringLiteral(keyNode) ||
          ts.isNoSubstitutionTemplateLiteral(keyNode)
            ? keyNode.text
            : undefined;

        const templateParts = ts.isTemplateExpression(keyNode)
          ? [
              { literal: keyNode.head.text },
              ...keyNode.templateSpans.flatMap((span) => [
                { dynamic: true as const },
                ...(span.literal.text ? [{ literal: span.literal.text }] : []),
              ]),
            ]
          : undefined;

        calls.push({
          line: startLine,
          staticKey,
          templateParts,
          rawKey: keyNode.getText(sf),
          argCount: node.arguments.length,
          passedKeys: parsePassedKeys(node.arguments),
        });
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  return calls;
}

function deepestParent(key: string, objects: Map<string, EnObject>) {
  const parts = key.split(".");

  for (let i = parts.length - 1; i >= 1; i--) {
    const parent = parts.slice(0, i).join(".");
    const meta = objects.get(parent);

    if (meta) {
      return { parent, missing: parts.slice(i).join("."), meta };
    }
  }

  return {
    parent: "(root)",
    missing: key,
    meta: objects.get("") ?? { startLine: 1, endLine: 1, children: [] },
  };
}

function cmdGet(args: string[], parsed: ParsedEnJson): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { limit: { type: "string" } },
  });

  const limit = parsePositiveInt(values.limit, 30);

  const key =
    positionals[0] ?? fail("Usage: translations.mts get <key|prefix>");

  const leaf = parsed.leaves.get(key);

  if (leaf) {
    const { resolved, brokenRefs } = resolveLokaliseValue(
      leaf.value,
      parsed.leaves
    );

    const ph = extractPlaceholders(resolved);
    const auto = ph.filter((p) => AUTO_PLACEHOLDERS.has(p));
    const parent = key.includes(".") ? key.slice(0, key.lastIndexOf(".")) : "";
    const leafName = key.slice(key.lastIndexOf(".") + 1);

    const siblings =
      parsed.objects.get(parent)?.children.filter((c) => c !== leafName) ?? [];

    out(`key: ${key}`);
    out(`location: ${EN_JSON_REL}:${leaf.line}`);
    out(`value: ${JSON.stringify(leaf.value)}`);

    if (resolved !== leaf.value) {
      out(`resolved: ${JSON.stringify(resolved)}`);
    }

    if (brokenRefs.length) {
      out(`broken [%key:] refs: ${brokenRefs.join(", ")}`);
    }

    out(
      `placeholders: ${
        ph.length
          ? `${ph.join(", ")}${auto.length ? ` (auto-merged via NAME_PLACEHOLDERS: ${auto.join(", ")})` : ""}`
          : "none"
      }`
    );
    const backrefs = parsed.backrefs.get(key) ?? [];

    if (backrefs.length) {
      out(
        `referenced by [%key:]: ${backrefs.slice(0, 10).join(", ")}${backrefs.length > 10 ? ` (+${backrefs.length - 10} more)` : ""}`
      );
    }

    if (siblings.length) {
      out(
        `siblings (${siblings.length}): ${siblings.slice(0, 20).join(", ")}${siblings.length > 20 ? ` (+${siblings.length - 20} more)` : ""}`
      );
    }

    return;
  }

  const obj = parsed.objects.get(key);

  if (obj) {
    const leaves = [...parsed.leaves].filter(([k]) => k.startsWith(`${key}.`));
    out(`prefix: ${key}`);
    out(`location: ${EN_JSON_REL}:${obj.startLine}-${obj.endLine}`);
    out(
      `direct children (${obj.children.length}): ${obj.children.slice(0, 25).join(", ")}${obj.children.length > 25 ? ` (+${obj.children.length - 25} more)` : ""}`
    );
    out(`leaf keys (${leaves.length}):`);

    for (const [k, v] of leaves.slice(0, limit)) {
      const { resolved } = resolveLokaliseValue(v.value, parsed.leaves);
      out(
        `  L${v.line}  ${k} = ${JSON.stringify(resolved.replaceAll("\n", "\\n"))}`
      );
    }

    if (leaves.length > limit) {
      out(
        `  ... (+${leaves.length - limit} more; pass --limit ${leaves.length})`
      );
    }

    return;
  }

  const d = deepestParent(key, parsed.objects);
  fail(
    `Not found: ${key}\nDeepest existing parent: ${d.parent} (${EN_JSON_REL}:${d.meta.startLine}-${d.meta.endLine})\nMissing segments: ${d.missing}`
  );
}

function cmdSearch(args: string[], parsed: ParsedEnJson): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "keys-only": { type: "boolean", default: false },
      "values-only": { type: "boolean", default: false },
      prefix: { type: "string" },
      limit: { type: "string" },
    },
  });

  const limit = parsePositiveInt(values.limit, 40);

  const terms = positionals
    .join(" ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (!terms.length) {
    fail(
      "Usage: translations.mts search <query> [--keys-only|--values-only] [--prefix <p>] [--limit N]"
    );
  }

  const matches = [...parsed.leaves].flatMap(([key, entry]) => {
    if (values.prefix && !key.startsWith(values.prefix)) {
      return [];
    }

    const { resolved } = resolveLokaliseValue(entry.value, parsed.leaves);

    const hay = values["keys-only"]
      ? key.toLowerCase()
      : values["values-only"]
        ? resolved.toLowerCase()
        : `${key}\n${resolved}`.toLowerCase();

    return terms.every((t) => hay.includes(t))
      ? [{ key, line: entry.line, raw: entry.value, resolved }]
      : [];
  });

  out(
    `Matches: ${matches.length} (showing ${Math.min(matches.length, limit)})`
  );

  for (const m of matches.slice(0, limit)) {
    const tag = m.raw !== m.resolved ? " [via %key]" : "";
    out(
      `L${m.line}  ${m.key} = ${JSON.stringify(m.resolved.replaceAll("\n", "\\n"))}${tag}`
    );
  }

  if (matches.length > limit) {
    out(
      `... (+${matches.length - limit} more; refine query or pass --limit N)`
    );
  }
}

function cmdWhere(args: string[], parsed: ParsedEnJson): void {
  const { positionals } = parseArgs({ args, allowPositionals: true });

  const key =
    positionals[0] ?? fail("Usage: translations.mts where <new.dotted.key>");

  const leaf = parsed.leaves.get(key);

  if (leaf) {
    out(
      `Already exists as leaf at ${EN_JSON_REL}:${leaf.line}\nvalue: ${JSON.stringify(leaf.value)}`
    );

    return;
  }

  const obj = parsed.objects.get(key);

  if (obj) {
    out(
      `Already exists as object at ${EN_JSON_REL}:${obj.startLine}-${obj.endLine}\nchildren (${obj.children.length}): ${obj.children.slice(0, 25).join(", ")}`
    );

    return;
  }

  const d = deepestParent(key, parsed.objects);
  out(`target: ${key}`);
  out(
    `existing parent: ${d.parent} (${EN_JSON_REL}:${d.meta.startLine}-${d.meta.endLine})`
  );
  out(`missing segments: ${d.missing}`);
  out(`existing children in parent (${d.meta.children.length}):`);

  for (const child of d.meta.children.slice(0, 25)) {
    const path = d.parent === "(root)" ? child : `${d.parent}.${child}`;
    const cLeaf = parsed.leaves.get(path);
    const cObj = parsed.objects.get(path);

    if (cLeaf) {
      out(`  L${cLeaf.line}  ${child} (leaf)`);
    } else if (cObj) {
      out(`  L${cObj.startLine}-${cObj.endLine}  ${child} (object)`);
    }
  }
}

function cmdRefs(args: string[], root: string, parsed: ParsedEnJson): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { limit: { type: "string" } },
  });

  const limit = parsePositiveInt(values.limit, 20);

  const key =
    positionals[0] ??
    fail("Usage: translations.mts refs <dotted.key> [--limit N]");

  const landingNamespaces = new Set(
    parsed.objects.get(LANDING_PAGE_NS)?.children ?? []
  );

  const refs = findKeyReferences(
    key,
    loadTsIndex(root, parsed.topNamespaces, landingNamespaces),
    parsed.backrefs,
    limit
  );

  const leaf = parsed.leaves.get(key);
  out(
    `key: ${key}${leaf ? ` (${EN_JSON_REL}:${leaf.line})` : " (NOT in en.json)"}`
  );

  if (refs.isBackendOrDomainNamespace) {
    out("note: top-level backend/domain-driven namespace");
  }

  out(`static references (${refs.staticMatches.length}):`);
  refs.staticMatches.forEach((m) => out(`  ${m.file}:${m.line}  ${m.snippet}`));

  if (refs.lokaliseRefs.length) {
    out(`referenced by [%key:] in en.json (${refs.lokaliseRefs.length}):`);
    refs.lokaliseRefs.slice(0, limit).forEach((k) => out(`  ${k}`));
  }

  if (!refs.staticMatches.length) {
    out(`dynamic lookup candidates (${refs.dynamicMatches.length}):`);
    refs.dynamicMatches.forEach((m) =>
      out(`  ${m.file}:${m.line}  [${m.prefix}]  ${m.snippet}`)
    );
  }
}

function cmdCheckDiff(
  args: string[],
  root: string,
  parsed: ParsedEnJson
): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { "fail-on-findings": { type: "boolean", default: false } },
  });

  const base = resolveDiffBase(
    root,
    [EN_JSON_REL, ...CODE_ROOTS],
    positionals[0]
  );

  const baseLeaves = parseEnJson(
    runGit(root, ["show", `${base}:${EN_JSON_REL}`])
  ).leaves;

  const added: string[] = [];
  const changed: string[] = [];
  const removed = [...baseLeaves.keys()].filter((k) => !parsed.leaves.has(k));

  for (const [k, entry] of parsed.leaves) {
    const prev = baseLeaves.get(k);

    if (!prev) {
      added.push(k);
    } else if (prev.value !== entry.value) {
      changed.push(k);
    }
  }

  const diffFiles = parseUnifiedDiff(gitDiffUnified(root, base, CODE_ROOTS));

  if (base === "HEAD") {
    for (const rel of listUntracked(root, CODE_ROOTS).filter((f) =>
      f.endsWith(".ts")
    )) {
      if (!diffFiles.has(rel)) {
        diffFiles.set(rel, {
          addedRanges: [],
          deletedSeams: [],
          removedLines: [],
          addedLines: [],
        });
      }
    }
  }

  const landingNamespaces = new Set(
    parsed.objects.get(LANDING_PAGE_NS)?.children ?? []
  );

  const tsIndex = loadTsIndex(root, parsed.topNamespaces, landingNamespaces);
  const findings: string[] = [];
  const reportedMissing = new Set<string>();

  for (const k of [...added, ...changed]) {
    const entry = parsed.leaves.get(k);

    if (!entry) {
      continue;
    }

    const { brokenRefs } = resolveLokaliseValue(entry.value, parsed.leaves);

    if (brokenRefs.length) {
      findings.push(
        `broken [%key:] in ${k} (${EN_JSON_REL}:${entry.line}): ${brokenRefs.join(", ")}`
      );
    }
  }

  const findCorpusCalls = (key: string) => {
    const shortKey = key.startsWith(LANDING_PAGE_PREFIX)
      ? key.slice(LANDING_PAGE_PREFIX.length)
      : undefined;

    const matches: { relPath: string; call: LocalizeCall }[] = [];

    for (const file of tsIndex.corpus) {
      const hasKey =
        file.content.includes(key) ||
        Boolean(
          shortKey &&
          isLandingPageFile(file.relPath) &&
          file.content.includes(shortKey)
        );

      if (!hasKey) {
        continue;
      }

      for (const call of extractLocalizeCalls(
        file.relPath,
        file.content,
        null
      )) {
        if (
          call.staticKey !== undefined &&
          normalizeCallKey(file.relPath, call.staticKey, parsed) === key
        ) {
          matches.push({ relPath: file.relPath, call });
        }
      }
    }

    return matches;
  };

  for (const k of removed) {
    const backrefs = parsed.backrefs.get(k);

    if (backrefs?.length) {
      findings.push(
        `removed key ${k} is still referenced by [%key:] in: ${backrefs.join(", ")}`
      );
    }

    if (k.startsWith("component.")) {
      continue;
    }

    for (const { relPath, call } of findCorpusCalls(k)) {
      const siteId = `${relPath}:${call.line}:${k}`;

      if (!reportedMissing.has(siteId)) {
        reportedMissing.add(siteId);
        findings.push(
          `removed key ${k} is still called at ${relPath}:${call.line}`
        );
      }
    }
  }

  let staticAdded = 0;
  const dynamicAdded: { key: string; match: DynamicPattern }[] = [];
  const domainAdded: string[] = [];
  const unusedAdded: string[] = [];

  for (const k of added) {
    const refs = findKeyReferences(k, tsIndex, parsed.backrefs, 5);

    if (refs.staticMatches.length || refs.lokaliseRefs.length) {
      staticAdded++;
    } else if (refs.isBackendOrDomainNamespace) {
      domainAdded.push(k);
    } else if (refs.dynamicMatches.length) {
      dynamicAdded.push({ key: k, match: refs.dynamicMatches[0] });
    } else {
      unusedAdded.push(k);
      const line = parsed.leaves.get(k)?.line ?? 0;
      findings.push(`unused added key: ${k} (${EN_JSON_REL}:${line})`);
    }
  }

  const removedLits = new Set<string>();
  const litRe = /["'`]([a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+)+)["'`]/g;
  const landingLitRe = /["'`]([a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+)*)["'`]/g;

  for (const [rel, diff] of diffFiles) {
    if (!rel.endsWith(".ts")) {
      continue;
    }

    const landing = isLandingPageFile(rel);

    for (const line of diff.removedLines) {
      for (const m of line.matchAll(landing ? landingLitRe : litRe)) {
        const candidate = landing ? normalizeCallKey(rel, m[1], parsed) : m[1];

        if (parsed.leaves.has(candidate)) {
          removedLits.add(candidate);
        }
      }
    }
  }

  const orphanedDynamic: { key: string; match: DynamicPattern }[] = [];

  for (const k of removedLits) {
    const refs = findKeyReferences(k, tsIndex, parsed.backrefs, 5);

    if (
      refs.staticMatches.length ||
      refs.lokaliseRefs.length ||
      refs.isBackendOrDomainNamespace
    ) {
      continue;
    }

    if (refs.dynamicMatches.length) {
      orphanedDynamic.push({ key: k, match: refs.dynamicMatches[0] });
    } else {
      const line = parsed.leaves.get(k)?.line ?? 0;
      findings.push(
        `orphaned key still in en.json: ${k} (${EN_JSON_REL}:${line})`
      );
    }
  }

  const allKeys = [...parsed.leaves.keys()];
  const checkedSites = new Set<string>();

  const checkPh = (
    rel: string,
    call: LocalizeCall,
    key: string,
    leaf: EnLeaf
  ): void => {
    const id = `${rel}:${call.line}:${key}`;

    if (checkedSites.has(id)) {
      return;
    }

    checkedSites.add(id);

    const expected = extractPlaceholders(
      resolveLokaliseValue(leaf.value, parsed.leaves).resolved
    );

    const required = expected.filter((p) => !AUTO_PLACEHOLDERS.has(p));

    if (call.argCount === 1) {
      if (required.length) {
        findings.push(
          `placeholder mismatch at ${rel}:${call.line} (${key}): missing ${required.join(", ")}`
        );
      }

      return;
    }

    if (call.passedKeys === null) {
      return;
    }

    const passed = new Set(call.passedKeys);
    const expSet = new Set(expected);
    const missing = required.filter((p) => !passed.has(p));
    const extra = call.passedKeys.filter((p) => !expSet.has(p));

    if (missing.length || extra.length) {
      const parts = [
        missing.length ? `missing [${missing.join(", ")}]` : "",
        extra.length ? `unexpected [${extra.join(", ")}]` : "",
      ].filter(Boolean);

      findings.push(
        `placeholder mismatch at ${rel}:${call.line} (${key}): ${parts.join("; ")}`
      );
    }
  };

  for (const [rel, diff] of diffFiles) {
    const abs = join(root, rel);

    if (!rel.endsWith(".ts") || !existsSync(abs)) {
      continue;
    }

    const filter: LineFilter | null =
      diff.addedRanges.length || diff.deletedSeams.length
        ? {
            addedRanges: diff.addedRanges,
            deletedSeams: diff.deletedSeams,
          }
        : null;

    for (const call of extractLocalizeCalls(
      rel,
      readFileSync(abs, "utf8"),
      filter
    )) {
      if (call.staticKey !== undefined) {
        if (call.staticKey.startsWith("component.")) {
          continue;
        }

        const resolvedKey = normalizeCallKey(rel, call.staticKey, parsed);
        const leaf = parsed.leaves.get(resolvedKey);

        if (!leaf) {
          if (parsed.topNamespaces.has(resolvedKey.split(".")[0])) {
            const siteId = `${rel}:${call.line}:${resolvedKey}`;

            if (!reportedMissing.has(siteId)) {
              reportedMissing.add(siteId);
              findings.push(
                `missing translation key in ${rel}:${call.line}: ${resolvedKey}`
              );
            }
          }

          continue;
        }

        checkPh(rel, call, resolvedKey, leaf);
      } else if (call.templateParts) {
        const firstLit =
          "literal" in call.templateParts[0]
            ? call.templateParts[0].literal
            : "";

        if (!firstLit || firstLit.startsWith("component.")) {
          continue;
        }

        const landingPrefix =
          isLandingPageFile(rel) &&
          !parsed.topNamespaces.has(firstLit.split(".")[0])
            ? LANDING_PAGE_PREFIX
            : "";

        const effectiveFirst = `${landingPrefix}${firstLit}`;

        if (!parsed.topNamespaces.has(effectiveFirst.split(".")[0])) {
          continue;
        }

        const re = new RegExp(
          `^${escapeRe(landingPrefix)}${call.templateParts.map((p) => ("dynamic" in p ? ".+" : escapeRe(p.literal))).join("")}$`
        );

        if (!allKeys.some((k) => re.test(k))) {
          findings.push(
            `dynamic key matches 0 keys in en.json at ${rel}:${call.line}: ${call.rawKey}`
          );
        }
      }
    }
  }

  const placeholderCandidates = new Set(changed);

  for (const current of placeholderCandidates) {
    for (const ref of parsed.backrefs.get(current) ?? []) {
      placeholderCandidates.add(ref);
    }
  }

  for (const k of placeholderCandidates) {
    const prevEntry = baseLeaves.get(k);
    const currLeaf = parsed.leaves.get(k);

    if (!prevEntry || !currLeaf) {
      continue;
    }

    const prevPh = extractPlaceholders(
      resolveLokaliseValue(prevEntry.value, baseLeaves).resolved
    ).join(",");

    const currPh = extractPlaceholders(
      resolveLokaliseValue(currLeaf.value, parsed.leaves).resolved
    ).join(",");

    if (prevPh === currPh) {
      continue;
    }

    for (const { relPath, call } of findCorpusCalls(k)) {
      checkPh(relPath, call, k, currLeaf);
    }
  }

  out(`Base: ${base} -> working tree`);
  out(
    `en.json changes: +${added.length} added, -${removed.length} removed, ~${changed.length} changed`
  );
  out(
    `TS files touched: ${[...diffFiles.keys()].filter((f) => f.endsWith(".ts")).length}`
  );

  if (added.length) {
    out(
      `Added key usage: ${staticAdded} static/[%key:], ${dynamicAdded.length} dynamic candidate(s), ${domainAdded.length} backend/domain namespace, ${unusedAdded.length} unused`
    );
    dynamicAdded.forEach((d) =>
      out(
        `  dynamic candidate: ${d.key} -> ${d.match.file}:${d.match.line} [${d.match.prefix}]`
      )
    );
  }

  if (orphanedDynamic.length) {
    out(
      `Removed TS literals still matched dynamically (${orphanedDynamic.length}, verify if needed):`
    );
    orphanedDynamic.forEach((d) =>
      out(`  ${d.key} -> ${d.match.file}:${d.match.line} [${d.match.prefix}]`)
    );
  }

  if (!findings.length) {
    out("Findings: 0 (clean)");

    return;
  }

  out(`Findings (${findings.length}):`);
  findings.forEach((f) => out(`  - ${f}`));

  if (values["fail-on-findings"]) {
    process.exit(1);
  }
}

const USAGE = `Usage: node script/lookup/translations.mts <command> [options]

Commands:
  get <key|prefix> [--limit N]
      Exact line number, raw and resolved [%key:] values, placeholders, and siblings.
  search <query> [--keys-only|--values-only] [--prefix <p>] [--limit N]
      Search flattened dotted keys and resolved English strings.
  where <new.dotted.key>
      Find deepest existing parent object and line range in src/translations/en.json.
  refs <dotted.key> [--limit N]
      Find static references, [%key:] backrefs, and dynamic lookup candidates.
  check-diff [base] [--fail-on-findings]
      Audit en.json and TS localize() changes vs base.`;

const COMMANDS = new Map<
  string,
  (args: string[], root: string, parsed: ParsedEnJson) => void
>([
  ["get", (args, _root, parsed) => cmdGet(args, parsed)],
  ["search", (args, _root, parsed) => cmdSearch(args, parsed)],
  ["where", (args, _root, parsed) => cmdWhere(args, parsed)],
  ["refs", cmdRefs],
  ["check-diff", cmdCheckDiff],
]);

if (isMain(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);

  if (!cmd || cmd === "-h" || cmd === "--help") {
    out(USAGE);
    process.exit(cmd ? 0 : 1);
  }

  const run = COMMANDS.get(cmd) ?? fail(`Unknown command: ${cmd}\n\n${USAGE}`);
  const root = findRepoRoot(EN_JSON_REL, import.meta.url);
  run(args, root, parseEnJson(readFileSync(join(root, EN_JSON_REL), "utf8")));
}
