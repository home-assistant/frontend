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

const normalizeCallKey = (relPath: string, key: string): string =>
  isLandingPageFile(relPath) && !key.startsWith(LANDING_PAGE_PREFIX)
    ? `${LANDING_PAGE_PREFIX}${key}`
    : key;

// landing-page/ files call `landing-page.<short>` as `<short>`. When `<short>`
// is itself a frontend key, such as `ui.*`, the shared src/ components that the
// landing page renders call it that way too.
const landingShortKey = (key: string, topNamespaces: Set<string>) => {
  if (!key.startsWith(LANDING_PAGE_PREFIX)) {
    return undefined;
  }

  const short = key.slice(LANDING_PAGE_PREFIX.length);

  return { short, shared: topNamespaces.has(short.split(".")[0]) };
};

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

const PRIMITIVE_TYPE_KINDS = new Set([
  ts.SyntaxKind.StringKeyword,
  ts.SyntaxKind.NumberKeyword,
  ts.SyntaxKind.BooleanKeyword,
]);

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

export type TemplatePart =
  { literal: string } | { dynamic: true; values?: string[] };

export interface LocalizeCall {
  line: number;
  endLine: number;
  staticKey?: string;
  templateParts?: TemplatePart[];
  rawKey: string;
  argCount: number;
  passedKeys: string[] | null;
  localWrapper: boolean;
  // One branch of `localize(cond ? "a" : "b", ...)`: the arguments serve
  // every branch, so extras another branch needs are expected.
  fromConditional: boolean;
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
  topNamespaces: Set<string>;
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

const templateCallRe = (
  relPath: string,
  parts: TemplatePart[],
  openSpan = ".+"
) =>
  new RegExp(
    `^${parts
      .map((p, i) =>
        "dynamic" in p
          ? p.values
            ? `(?:${p.values.map(escapeRe).join("|")})`
            : openSpan
          : escapeRe(i === 0 ? normalizeCallKey(relPath, p.literal) : p.literal)
      )
      .join("")}$`
  );

// The exact keys a template names, when every substitution is a known literal,
// such as `ui.x.${on ? "stop" : "start"}`. Undefined when one is open or the
// keys would run past maxKeys.
const expandTemplateKeys = (
  relPath: string,
  parts: TemplatePart[],
  maxKeys = 64
): string[] | undefined => {
  let keys = [""];

  for (const part of parts) {
    const options = "dynamic" in part ? part.values : [part.literal];

    if (!options?.length || keys.length * options.length > maxKeys) {
      return undefined;
    }

    keys = keys.flatMap((key) => options.map((option) => `${key}${option}`));
  }

  return [...new Set(keys.map((key) => normalizeCallKey(relPath, key)))];
};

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

  const keyPrefixFor = (file: string, head: string): string | undefined => {
    const landing =
      isLandingPageFile(file) && !head.startsWith(LANDING_PAGE_PREFIX);

    if (
      !(landing ? landingNamespaces : topNamespaces).has(head.split(".")[0])
    ) {
      return undefined;
    }

    return landing ? LANDING_PAGE_PREFIX : "";
  };

  const templateStartRe = /`[a-zA-Z0-9_-]+\.[a-zA-Z0-9_.-]*\$\{/;
  const templateHeadRe = /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_.-]*$/;
  const dotRe = /["']([a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+){2,}\.)["']/g;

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

  const collectTemplates = (file: string, content: string) => {
    const sf = ts.createSourceFile(
      file,
      content,
      ts.ScriptTarget.Latest,
      false
    );

    const visit = (node: ts.Node): void => {
      if (
        (ts.isTemplateExpression(node) ||
          (ts.isTemplateLiteralTypeNode(node) &&
            !node.templateSpans.some((span) =>
              PRIMITIVE_TYPE_KINDS.has(span.type.kind)
            ))) &&
        templateHeadRe.test(node.head.text)
      ) {
        const keyPrefix = keyPrefixFor(file, node.head.text);

        if (keyPrefix !== undefined) {
          const headText = `${keyPrefix}${node.head.text}`;

          const chunks = [
            headText,
            ...node.templateSpans.map((span) => span.literal.text),
          ];

          const pattern = [
            escapeRe(headText),
            ...node.templateSpans.map((span) => {
              const vals = ts.isTemplateExpression(node)
                ? literalValues(span.expression)
                : undefined;

              const hole = vals?.length
                ? `(?:${vals.map(escapeRe).join("|")})`
                : "[^\\s]+";

              return `${hole}${escapeRe(span.literal.text)}`;
            }),
          ].join("");

          const start = node.getStart(sf);

          dynamicTemplates.push({
            re: new RegExp(`^${pattern}$`),
            prefix: headText,
            specificity: chunks.reduce((sum, c) => sum + c.length, 0),
            file,
            line: lineAt(content, start),
            snippet: snippetAt(content, start),
          });
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sf);
  };

  for (const relPath of relFiles) {
    const file = relPath.replaceAll("\\", "/");
    const content = readFileSync(join(root, relPath), "utf8");
    corpus.push({ relPath: file, content });

    if (file === "src/common/translations/localize.ts") {
      continue;
    }

    if (templateStartRe.test(content)) {
      collectTemplates(file, content);
    }

    for (const m of content.matchAll(dotRe)) {
      const keyPrefix = keyPrefixFor(file, m[1]);
      const normalized = `${keyPrefix}${m[1]}`;

      if (keyPrefix !== undefined && !broad.has(normalized)) {
        dynamicPrefixes.push({
          prefix: normalized,
          specificity: normalized.length,
          file,
          line: lineAt(content, m.index),
          snippet: snippetAt(content, m.index),
        });
      }
    }
  }

  return { corpus, dynamicTemplates, dynamicPrefixes, topNamespaces };
}

export function findKeyReferences(
  key: string,
  tsIndex: TsIndex,
  backrefs: Map<string, string[]>,
  maxMatches = 20
) {
  const staticMatches: {
    file: string;
    line: number;
    snippet: string;
    form: string;
  }[] = [];

  const dynamicMatches: DynamicPattern[] = [];
  const staticRe = new RegExp(`["'\`]${escapeRe(key)}["'\`]`, "g");
  const landingShort = landingShortKey(key, tsIndex.topNamespaces);

  const landingStaticRe = landingShort
    ? new RegExp(`["'\`]${escapeRe(landingShort.short)}["'\`]`, "g")
    : undefined;

  const seenStatic = new Set<string>();

  for (const { relPath, content } of tsIndex.corpus) {
    if (relPath === "src/common/translations/localize.ts") {
      continue;
    }

    const landing = isLandingPageFile(relPath);
    const checks: [RegExp, string][] = [];

    if ((!landing || landingShort) && content.includes(key)) {
      checks.push([staticRe, key]);
    }

    if (
      landingShort &&
      landingStaticRe &&
      (landing || landingShort.shared) &&
      content.includes(landingShort.short)
    ) {
      checks.push([landingStaticRe, landingShort.short]);
    }

    for (const [re, form] of checks) {
      for (const m of content.matchAll(re)) {
        const line = lineAt(content, m.index);
        const id = `${relPath}:${line}:${m.index}`;

        if (!seenStatic.has(id)) {
          seenStatic.add(id);
          staticMatches.push({
            file: relPath,
            line,
            snippet: snippetAt(content, m.index),
            form,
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

    const forms = landingShort?.shared ? [key, landingShort.short] : [key];

    for (const tpl of tsIndex.dynamicTemplates) {
      if (forms.some((form) => tpl.re?.test(form))) {
        add(tpl, 100);
      }
    }

    for (const pref of tsIndex.dynamicPrefixes) {
      if (forms.some((form) => form.startsWith(pref.prefix))) {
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

const literalValues = (expr: ts.Expression): string[] | undefined => {
  const node = unwrap(expr);

  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return [node.text];
  }

  if (ts.isConditionalExpression(node)) {
    const whenTrue = literalValues(node.whenTrue);
    const whenFalse = literalValues(node.whenFalse);

    return whenTrue && whenFalse ? [...whenTrue, ...whenFalse] : undefined;
  }

  return undefined;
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

const isFunctionValue = (expr: ts.Expression | undefined): boolean => {
  const value = expr && unwrap(expr);

  return (
    value !== undefined &&
    (ts.isArrowFunction(value) || ts.isFunctionExpression(value))
  );
};

// A file-local helper named localize or _localize, such as a method that adds
// a panel prefix, takes short keys that are not full en.json keys.
const isLocalWrapperCall = (call: ts.CallExpression): boolean => {
  const callee = call.expression;

  if (
    ts.isPropertyAccessExpression(callee) &&
    callee.expression.kind === ts.SyntaxKind.ThisKeyword
  ) {
    for (let node = call.parent; !ts.isSourceFile(node); node = node.parent) {
      if (ts.isClassLike(node)) {
        const member = node.members.find(
          (m) =>
            m.name &&
            ts.isIdentifier(m.name) &&
            m.name.text === callee.name.text
        );

        return (
          member !== undefined &&
          ((ts.isMethodDeclaration(member) && member.body !== undefined) ||
            (ts.isPropertyDeclaration(member) &&
              isFunctionValue(member.initializer)))
        );
      }
    }

    return false;
  }

  if (!ts.isIdentifier(callee)) {
    return false;
  }

  for (let node: ts.Node = call.parent; ; node = node.parent) {
    if (
      ts.isFunctionLike(node) &&
      node.parameters.some(
        (p) => ts.isIdentifier(p.name) && p.name.text === callee.text
      )
    ) {
      return false;
    }

    if (ts.isBlock(node) || ts.isSourceFile(node) || ts.isModuleBlock(node)) {
      for (const stmt of node.statements) {
        if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === callee.text) {
          return true;
        }

        if (ts.isVariableStatement(stmt)) {
          const decl = stmt.declarationList.declarations.find(
            (d) => ts.isIdentifier(d.name) && d.name.text === callee.text
          );

          if (decl) {
            return isFunctionValue(decl.initializer);
          }
        }
      }
    }

    if (ts.isSourceFile(node)) {
      return false;
    }
  }
};

// `cond ? "a" : other ? "b" : "c"` names a key in each branch.
const conditionalBranches = (expr: ts.Expression): ts.Expression[] => {
  const node = unwrap(expr);

  return ts.isConditionalExpression(node)
    ? [
        ...conditionalBranches(node.whenTrue),
        ...conditionalBranches(node.whenFalse),
      ]
    : [node];
};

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
    true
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
        const branches = conditionalBranches(node.arguments[0]);
        const passedKeys = parsePassedKeys(node.arguments);
        const localWrapper = isLocalWrapperCall(node);

        for (const keyNode of branches) {
          const staticKey =
            ts.isStringLiteral(keyNode) ||
            ts.isNoSubstitutionTemplateLiteral(keyNode)
              ? keyNode.text
              : undefined;

          const templateParts = ts.isTemplateExpression(keyNode)
            ? [
                { literal: keyNode.head.text },
                ...keyNode.templateSpans.flatMap((span) => [
                  {
                    dynamic: true as const,
                    values: literalValues(span.expression),
                  },
                  ...(span.literal.text
                    ? [{ literal: span.literal.text }]
                    : []),
                ]),
              ]
            : undefined;

          calls.push({
            line: startLine,
            endLine,
            staticKey,
            templateParts,
            rawKey: keyNode.getText(sf),
            argCount: node.arguments.length,
            passedKeys,
            localWrapper,
            fromConditional: branches.length > 1,
          });
        }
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

  const findCorpusCalls = (key: string, includeTemplates = false) => {
    const landingShort = landingShortKey(key, parsed.topNamespaces);
    const sharedShort = landingShort?.shared ? landingShort.short : undefined;

    // Closed templates, such as `ui.x.${on ? "stop" : "start"}`, name their
    // keys exactly, so removed keys look for them too.
    const templateFiles = new Set(
      tsIndex.dynamicTemplates
        .filter(
          (tpl) =>
            tpl.re?.test(key) ||
            (sharedShort !== undefined && tpl.re?.test(sharedShort))
        )
        .map((tpl) => tpl.file)
    );

    const matches: { relPath: string; call: LocalizeCall }[] = [];
    const multiSegment: { relPath: string; call: LocalizeCall }[] = [];

    for (const file of tsIndex.corpus) {
      const landing = isLandingPageFile(file.relPath);

      const hasKey =
        templateFiles.has(file.relPath) ||
        file.content.includes(key) ||
        Boolean(
          landingShort &&
          (landing || sharedShort) &&
          file.content.includes(landingShort.short)
        );

      if (!hasKey) {
        continue;
      }

      // A shared src/ component's call can also reach the landing-page copy.
      const callKeys =
        sharedShort !== undefined && !landing ? [key, sharedShort] : [key];

      for (const call of extractLocalizeCalls(
        file.relPath,
        file.content,
        null
      )) {
        if (call.staticKey !== undefined) {
          if (
            callKeys.includes(normalizeCallKey(file.relPath, call.staticKey))
          ) {
            matches.push({ relPath: file.relPath, call });
          }

          continue;
        }

        if (!call.templateParts) {
          continue;
        }

        const expanded = expandTemplateKeys(file.relPath, call.templateParts);

        if (expanded) {
          if (callKeys.some((k) => expanded.includes(k))) {
            matches.push({ relPath: file.relPath, call });
          }

          continue;
        }

        // A template without a literal head, such as `${base}.name`, could
        // be any key, so it can't be tied to this one.
        if (
          !includeTemplates ||
          !("literal" in call.templateParts[0]) ||
          !call.templateParts[0].literal
        ) {
          continue;
        }

        const oneSegment = templateCallRe(
          file.relPath,
          call.templateParts,
          "[^.]+"
        );

        const anySegments = templateCallRe(file.relPath, call.templateParts);

        if (callKeys.some((k) => oneSegment.test(k))) {
          matches.push({ relPath: file.relPath, call });
        } else if (callKeys.some((k) => anySegments.test(k))) {
          multiSegment.push({ relPath: file.relPath, call });
        }
      }
    }

    // A placeholder in a template, such as `ui.zz.${path}`, can stand for
    // several segments, but most stand for one. Count the longer reach only
    // when nothing else reaches the key.
    return matches.length ? matches : multiSegment;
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

    const calls = findCorpusCalls(k);

    for (const { relPath, call } of calls) {
      const siteId = `${relPath}:${call.line}:${k}`;

      if (!reportedMissing.has(siteId)) {
        reportedMissing.add(siteId);
        findings.push(
          `removed key ${k} is still called at ${relPath}:${call.line}`
        );
      }
    }

    // Also catch the key passed around as a value, such as `{ labelKey: "..." }`.
    // A dotless landing-page short key, such as `header`, also reads as a CSS
    // class or attribute, so only its localize() calls count.
    for (const match of findKeyReferences(k, tsIndex, parsed.backrefs, 50)
      .staticMatches) {
      const siteId = `${match.file}:${match.line}:${k}`;

      if (
        !match.form.includes(".") ||
        reportedMissing.has(siteId) ||
        calls.some(
          ({ relPath, call }) =>
            relPath === match.file &&
            call.line <= match.line &&
            match.line <= call.endLine
        )
      ) {
        continue;
      }

      reportedMissing.add(siteId);
      findings.push(
        `removed key ${k} is still referenced at ${match.file}:${match.line}`
      );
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
        const candidates = landing
          ? [normalizeCallKey(rel, m[1])]
          : [
              m[1],
              ...(parsed.topNamespaces.has(m[1].split(".")[0])
                ? [`${LANDING_PAGE_PREFIX}${m[1]}`]
                : []),
            ];

        for (const candidate of candidates) {
          if (parsed.leaves.has(candidate)) {
            removedLits.add(candidate);
          }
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

  const placeholdersOf = (leaf: EnLeaf) =>
    extractPlaceholders(
      resolveLokaliseValue(leaf.value, parsed.leaves).resolved
    );

  // allowed: what the call may pass besides expected, or null to leave extra
  // arguments to another key's check.
  const placeholderMismatch = (
    call: LocalizeCall,
    expected: string[],
    allowed: ReadonlySet<string> | null = new Set(expected)
  ): string | undefined => {
    const required = expected.filter((p) => !AUTO_PLACEHOLDERS.has(p));

    if (call.argCount === 1) {
      return required.length ? `missing ${required.join(", ")}` : undefined;
    }

    if (call.passedKeys === null) {
      return undefined;
    }

    const passed = new Set(call.passedKeys);
    const missing = required.filter((p) => !passed.has(p));

    const extra =
      call.fromConditional || !allowed
        ? []
        : call.passedKeys.filter((p) => !allowed.has(p));

    if (!missing.length && !extra.length) {
      return undefined;
    }

    return [
      missing.length ? `missing [${missing.join(", ")}]` : "",
      extra.length ? `unexpected [${extra.join(", ")}]` : "",
    ]
      .filter(Boolean)
      .join("; ");
  };

  const checkPh = (
    rel: string,
    call: LocalizeCall,
    key: string,
    leaf: EnLeaf,
    allowed?: ReadonlySet<string> | null
  ): void => {
    const id = `${rel}:${call.line}:${key}`;

    if (checkedSites.has(id)) {
      return;
    }

    checkedSites.add(id);

    const mismatch = placeholderMismatch(call, placeholdersOf(leaf), allowed);

    if (mismatch) {
      findings.push(
        `placeholder mismatch at ${rel}:${call.line} (${key}): ${mismatch}`
      );
    }
  };

  const reportMissingKey = (rel: string, call: LocalizeCall, key: string) => {
    if (call.localWrapper && !parsed.topNamespaces.has(key.split(".")[0])) {
      return;
    }

    const siteId = `${rel}:${call.line}:${key}`;

    if (!reportedMissing.has(siteId)) {
      reportedMissing.add(siteId);
      findings.push(`missing translation key in ${rel}:${call.line}: ${key}`);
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

        const resolvedKey = normalizeCallKey(rel, call.staticKey);
        const leaf = parsed.leaves.get(resolvedKey);

        if (!leaf) {
          reportMissingKey(rel, call, resolvedKey);
          continue;
        }

        checkPh(rel, call, resolvedKey, leaf);
      } else if (call.templateParts) {
        const expanded = expandTemplateKeys(rel, call.templateParts);

        if (!expanded) {
          const firstLit =
            "literal" in call.templateParts[0]
              ? call.templateParts[0].literal
              : "";

          if (
            !firstLit ||
            firstLit.startsWith("component.") ||
            (call.localWrapper &&
              !parsed.topNamespaces.has(
                normalizeCallKey(rel, firstLit).split(".")[0]
              ))
          ) {
            continue;
          }

          const re = templateCallRe(rel, call.templateParts);

          if (!allKeys.some((k) => re.test(k))) {
            findings.push(
              `dynamic key matches 0 keys in en.json at ${rel}:${call.line}: ${call.rawKey}`
            );
          }

          continue;
        }

        const found: [string, EnLeaf][] = [];

        for (const key of expanded) {
          const leaf = parsed.leaves.get(key);

          if (leaf) {
            found.push([key, leaf]);
          } else if (!key.startsWith("component.")) {
            reportMissingKey(rel, call, key);
          }
        }

        // The arguments serve every key, so one passed for any of them is
        // expected, and the first unchecked key reports the rest once. Skip
        // extras when any alternative is missing, as it may own them.
        let allowed: Set<string> | null =
          found.length === expanded.length
            ? new Set(found.flatMap(([, leaf]) => placeholdersOf(leaf)))
            : null;

        for (const [key, leaf] of found) {
          const siteId = `${rel}:${call.line}:${key}`;

          if (checkedSites.has(siteId)) {
            continue;
          }

          checkPh(rel, call, key, leaf, allowed);
          allowed = null;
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
    );

    const currPh = extractPlaceholders(
      resolveLokaliseValue(currLeaf.value, parsed.leaves).resolved
    );

    if (prevPh.join(",") === currPh.join(",")) {
      continue;
    }

    const prevSet = new Set(prevPh);
    const prevRequired = prevPh.filter((p) => !AUTO_PLACEHOLDERS.has(p));

    const addedRequired = currPh.filter(
      (p) => !AUTO_PLACEHOLDERS.has(p) && !prevSet.has(p)
    );

    for (const { relPath, call } of findCorpusCalls(k, true)) {
      if (!call.templateParts) {
        checkPh(relPath, call, k, currLeaf);
        continue;
      }

      // A template call serves several keys and passes what all of them need,
      // so only a placeholder this change adds and the call lacks counts. One
      // that lacked k's placeholders before doesn't serve k.
      const id = `${relPath}:${call.line}:${k}`;

      if (checkedSites.has(id) || (call.argCount !== 1 && !call.passedKeys)) {
        continue;
      }

      checkedSites.add(id);

      const passedKeys = call.passedKeys ?? [];

      if (prevRequired.some((p) => !passedKeys.includes(p))) {
        continue;
      }

      const missing = addedRequired.filter((p) => !passedKeys.includes(p));

      if (missing.length) {
        findings.push(
          `placeholder mismatch at ${relPath}:${call.line} (${k}): ${call.argCount === 1 ? `missing ${missing.join(", ")}` : `missing [${missing.join(", ")}]`}`
        );
      }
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
