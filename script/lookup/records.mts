#!/usr/bin/env node
/**
 * Query and audit Home Assistant component records (`src/components/**\/*.record.md`)
 * without globbing 398 Markdown files or walking `related` links by hand.
 *
 * Parses record frontmatter via `js-yaml` + `superstruct` and body
 * markers (`[open]`, `[drift]`, `Mismatch:`, `Ruled out`, and `Use something else`
 * links) to build both outgoing and reverse reference graphs.
 *
 * Commands:
 *   node script/lookup/records.mts find <tag|path|name> [--limit N]
 *   node script/lookup/records.mts related <tag|code-path|record-path>
 *   node script/lookup/records.mts check-diff [base] [--fail-on-findings]
 *   node script/lookup/records.mts list [--status field=value] [--open] [--drift] [--mismatch] [--ruled-out] [--limit N]
 *   node script/lookup/records.mts validate [--fail-on-findings]
 *
 * Caveats:
 * - Dialogs (`dialog-*`, `DialogMixin`, `DialogHistoryMixin`, `HassDialog`) are
 *   excluded from missing-record checks per `ha-frontend-component-records`.
 * - `check-diff` flags removals of `[open]` and statuses changed to `approved`,
 *   which require editor approval.
 */
import { existsSync, globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { load as loadYaml, YAMLException } from "js-yaml";
import {
  array,
  coerce,
  mask,
  object,
  omit,
  record,
  string,
  unknown,
  validate,
} from "superstruct";
import type { Struct } from "superstruct";
import {
  fail,
  findRepoRoot,
  isMain,
  listUntracked,
  out,
  parsePositiveInt,
  resolveDiffBase,
  runGit,
  splitFrontmatter,
} from "./shared.mts";

const COMPONENTS_DIR = "src/components";
const TEMPLATE_REL = "src/components/component-record.template.md";

// An empty YAML value (`figma:`) loads as null: read it as unset.
const optionalField = <T, S>(struct: Struct<T, S>, fallback: T) =>
  coerce(struct, unknown(), (value) => value ?? fallback);

const RECORD_FRONTMATTER = object({
  component: optionalField(string(), ""),
  element: optionalField(string(), ""),
  code: optionalField(array(string()), []),
  figma: optionalField(string(), ""),
  related: optionalField(array(string()), []),
  lifecycle: optionalField(string(), ""),
  status: optionalField(record(string(), optionalField(string(), "")), {}),
  editors: optionalField(array(string()), []),
});

const isFrontmatterField = (
  key: PropertyKey
): key is keyof typeof RECORD_FRONTMATTER.schema =>
  key in RECORD_FRONTMATTER.schema;

export interface ComponentRecord {
  path: string;
  stem: string;
  component: string;
  element: string;
  code: string[];
  figma: string;
  related: string[];
  lifecycle: string;
  status: Record<string, string>;
  editors: string[];
  frontmatterErrors: string[];
  openItems: string[];
  driftItems: string[];
  mismatchItems: string[];
  ruledOut: string[];
  useSomethingElse: string[];
}

export interface RecordsIndex {
  records: ComponentRecord[];
  byPath: Map<string, ComponentRecord>;
  byElement: Map<string, ComponentRecord>;
  byCode: Map<string, ComponentRecord>;
  reverseRelated: Map<string, string[]>;
  reverseUseElse: Map<string, string[]>;
}

export function analyzeRecordBody(body: string) {
  const openItems: string[] = [];
  const driftItems: string[] = [];
  const mismatchItems: string[] = [];
  const ruledOut: string[] = [];
  const useSomethingElse: string[] = [];
  let section = "";
  let sub = "";
  let group = "";
  let inRuledOut = false;
  let inUseElse = false;

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line) {
      continue;
    }

    const h2 = line.match(/^##\s+(.*)$/);

    if (h2) {
      section = h2[1].replace(/^\d+\.\s*/, "").trim();
      [sub, group, inRuledOut, inUseElse] = ["", "", false, false];
      continue;
    }

    const h3 = line.match(/^###\s+(.*)$/);

    if (h3) {
      sub = h3[1].trim();
      group = "";
      inRuledOut = /^ruled out$/i.test(sub);
      inUseElse = /^use something else$/i.test(sub);
      continue;
    }

    const bold = line.match(/^\*\*([^*]+)\*\*(?:\s+`\[review\]`)?$/);

    if (bold) {
      group = bold[1].trim();
      inUseElse = /^use something else$/i.test(group);
      continue;
    }

    const ctx = [section, sub, group].filter(Boolean).join(" > ") || "Body";

    if (line.includes("[open]")) {
      const stmt = line.match(/^- `([^`]+)`/);
      openItems.push(stmt ? `${ctx} (${stmt[1]})` : ctx);
    }

    if (line.includes("[drift]")) {
      driftItems.push(`${ctx}: ${line.slice(0, 120)}`);
    }

    if (/^(?:-\s+(?:`[^`]+`\s+)?)?Mismatch:/i.test(line)) {
      mismatchItems.push(`${ctx}: ${line.slice(0, 120)}`);
    }

    if (inRuledOut && line.startsWith("- ")) {
      ruledOut.push(line.slice(2).trim());
    }

    if (inUseElse) {
      for (const m of line.matchAll(/`([^`]+\.record\.md)`/g)) {
        useSomethingElse.push(m[1]);
      }
    }
  }

  return {
    openItems,
    driftItems,
    mismatchItems,
    ruledOut,
    useSomethingElse: [...new Set(useSomethingElse)],
  };
}

const STATUS_FIELDS = [
  "requirements",
  "design",
  "implementation",
  "usage",
] as const;

const readFrontmatter = (relPath: string, yamlText: string) => {
  if (!yamlText.trim()) {
    return { loaded: {}, error: undefined };
  }

  try {
    return { loaded: loadYaml(yamlText), error: undefined };
  } catch (err) {
    // The frontmatter starts on line 2, after the opening `---`.
    return {
      loaded: {},
      error:
        err instanceof YAMLException
          ? `${relPath}${err.mark ? `:${err.mark.line + 2}` : ""}: invalid YAML frontmatter (${err.reason})`
          : `${relPath}: invalid YAML frontmatter (${String(err)})`,
    };
  }
};

export function parseRecord(relPath: string, content: string): ComponentRecord {
  const { yamlText, body } = splitFrontmatter(content);
  const { loaded, error: yamlError } = readFrontmatter(relPath, yamlText);
  const frontmatterErrors = yamlError ? [yamlError] : [];

  const [error, valid] = validate(loaded, RECORD_FRONTMATTER, {
    coerce: true,
    mask: true,
  });

  const failures = error?.failures() ?? [];
  const notMapping = failures.some((failure) => !failure.path.length);

  const invalid = failures
    .map((failure) => failure.path[0])
    .filter(isFrontmatterField);

  frontmatterErrors.push(
    ...failures.map((failure) =>
      failure.path.length
        ? `${relPath}: frontmatter ${failure.path.join(".")} should be a ${failure.type}, got ${JSON.stringify(failure.value)}`
        : `${relPath}: frontmatter is not a YAML mapping`
    )
  );

  const defaults = mask({}, RECORD_FRONTMATTER);

  // Keep the fields that are valid when others are not.
  const data =
    valid ??
    (notMapping
      ? defaults
      : {
          ...defaults,
          ...mask(loaded, omit(RECORD_FRONTMATTER, invalid)),
        });

  return {
    path: relPath,
    stem: basename(relPath, ".record.md"),
    component: data.component,
    element: data.element,
    code: data.code,
    figma: data.figma,
    related: data.related,
    lifecycle: data.lifecycle,
    status: data.status,
    editors: data.editors,
    frontmatterErrors,
    ...analyzeRecordBody(body),
  };
}

function countOpenMarkers(rec: ComponentRecord): Map<string, number> {
  const counts = new Map<string, number>();

  for (const item of rec.openItems) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }

  if (rec.figma === "[open]") {
    counts.set("frontmatter figma", 1);
  }

  return counts;
}

export function loadRecordsIndex(root: string): RecordsIndex {
  const relPaths = globSync(`${COMPONENTS_DIR}/**/*.record.md`, { cwd: root })
    .map((p) => p.replaceAll("\\", "/"))
    .sort();

  const records: ComponentRecord[] = [];
  const byPath = new Map<string, ComponentRecord>();
  const byElement = new Map<string, ComponentRecord>();
  const byCode = new Map<string, ComponentRecord>();
  const reverseRelated = new Map<string, string[]>();
  const reverseUseElse = new Map<string, string[]>();

  for (const relPath of relPaths) {
    const rec = parseRecord(relPath, readFileSync(join(root, relPath), "utf8"));

    records.push(rec);
    byPath.set(relPath, rec);

    if (rec.element) {
      byElement.set(rec.element.toLowerCase(), rec);
    }

    rec.code.forEach((c) => byCode.set(c, rec));
  }

  for (const rec of records) {
    for (const rel of rec.related) {
      reverseRelated.set(rel, [...(reverseRelated.get(rel) ?? []), rec.path]);
    }

    for (const alt of rec.useSomethingElse) {
      reverseUseElse.set(alt, [...(reverseUseElse.get(alt) ?? []), rec.path]);
    }
  }

  return { records, byPath, byElement, byCode, reverseRelated, reverseUseElse };
}

export const definesCustomElement = (content: string): boolean =>
  /@customElement\s*\(/.test(content) ||
  /customElements\.define\s*\(/.test(content);

export const isDialogComponent = (relPath: string, content: string): boolean =>
  basename(relPath).startsWith("dialog-") ||
  /\b(?:DialogMixin|DialogHistoryMixin)\s*(?:<[^>]+>)?\s*\(/.test(content) ||
  /\bimplements\s+HassDialog\b/.test(content);

const formatStatus = (s: Record<string, string>) =>
  `req=${s.requirements ?? "?"} design=${s.design ?? "?"} impl=${s.implementation ?? "?"} usage=${s.usage ?? "?"}`;

function validateRecordLinks(rec: ComponentRecord, root: string): string[] {
  const issues: string[] = [];

  for (const [label, list] of [
    ["missing code target", rec.code],
    ["broken related link", rec.related],
    ["broken Use something else link", rec.useSomethingElse],
  ] as const) {
    for (const target of list) {
      if (!existsSync(join(root, target))) {
        issues.push(`${rec.path}: ${label} ${target}`);
      }
    }
  }

  return issues;
}

function resolveTarget(query: string, index: RecordsIndex) {
  const clean = query.replace(/^\.\//, "");

  const direct =
    index.byPath.get(clean) ??
    index.byCode.get(clean) ??
    index.byElement.get(clean.toLowerCase());

  if (direct) {
    return direct;
  }

  const lower = clean.toLowerCase();

  const matches = index.records.filter((r) =>
    [r.stem, r.component, `${r.stem}.ts`, `${r.stem}.record.md`].some(
      (v) => v.toLowerCase() === lower
    )
  );

  return matches.length === 1 ? matches[0] : undefined;
}

function printDetail(rec: ComponentRecord, index: RecordsIndex): void {
  out(`record: ${rec.path}`);
  out(`component: ${rec.component || "(unnamed)"}`);
  out(`element: ${rec.element || "(none)"}`);
  out(`code: ${rec.code.join(", ") || "(none)"}`);
  out(`lifecycle: ${rec.lifecycle || "(unset)"}`);
  out(`status: ${formatStatus(rec.status)}`);
  out(`figma: ${rec.figma || "(unset)"}`);
  out(
    `editors: ${rec.editors.length ? rec.editors.join(", ") : "UX team (empty)"}`
  );
  out(
    rec.openItems.length
      ? `open (${rec.openItems.length}): ${rec.openItems.join("; ")}`
      : "open: 0"
  );

  for (const [label, items] of [
    ["drift", rec.driftItems],
    ["mismatches", rec.mismatchItems],
    ["ruled out", rec.ruledOut],
  ] as const) {
    if (items.length) {
      out(`${label} (${items.length}):`);
      items.forEach((item) => out(`  - ${item}`));
    }
  }

  for (const [label, items] of [
    ["related", rec.related],
    ["use something else", rec.useSomethingElse],
    ["referenced by related", index.reverseRelated.get(rec.path) ?? []],
    [
      "referenced by use-something-else",
      index.reverseUseElse.get(rec.path) ?? [],
    ],
  ] as const) {
    if (items.length) {
      out(`${label} (${items.length}): ${items.join(", ")}`);
    }
  }
}

function cmdFind(args: string[], index: RecordsIndex): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { limit: { type: "string" } },
  });

  const limit = parsePositiveInt(values.limit, 30);
  const query = positionals.join(" ").trim();

  if (!query) {
    fail("Usage: records.mts find <tag|path|name> [--limit N]");
  }

  const exact = resolveTarget(query, index);

  if (exact) {
    printDetail(exact, index);

    return;
  }

  const terms = query.toLowerCase().split(/\s+/);

  const matches = index.records.filter((r) => {
    const hay =
      `${r.element} ${r.component} ${r.path} ${r.code.join(" ")}`.toLowerCase();

    return terms.every((t) => hay.includes(t));
  });

  if (!matches.length) {
    fail(`No component records matching: ${query}`);
  }

  if (matches.length === 1) {
    printDetail(matches[0], index);

    return;
  }

  out(
    `Matches: ${matches.length} (showing ${Math.min(matches.length, limit)})`
  );

  for (const r of matches.slice(0, limit)) {
    const markers = [
      r.openItems.length ? `open:${r.openItems.length}` : "",
      r.driftItems.length ? `drift:${r.driftItems.length}` : "",
      r.mismatchItems.length ? `mismatch:${r.mismatchItems.length}` : "",
      r.ruledOut.length ? `ruled-out:${r.ruledOut.length}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    out(
      `${r.element || r.stem} | ${r.path} | ${formatStatus(r.status)}${markers ? ` | ${markers}` : ""}`
    );
  }
}

function cmdRelated(args: string[], root: string, index: RecordsIndex): void {
  const query =
    args[0] ?? fail("Usage: records.mts related <tag|code-path|record-path>");

  const rec =
    resolveTarget(query, index) ??
    fail(`Could not uniquely resolve component record: ${query}`);

  const describe = (p: string) => {
    const t = index.byPath.get(p);

    return t
      ? `${p} (${t.element || t.stem}; ${formatStatus(t.status)})`
      : `${p} ${existsSync(join(root, p)) ? "(exists, not indexed)" : "(MISSING)"}`;
  };

  out(`record: ${rec.path} (${rec.element || rec.stem})`);

  for (const [label, arrow, list] of [
    ["related", "->", rec.related],
    ["use something else", "->", rec.useSomethingElse],
    ["referenced by related", "<-", index.reverseRelated.get(rec.path) ?? []],
    [
      "referenced by use-something-else",
      "<-",
      index.reverseUseElse.get(rec.path) ?? [],
    ],
  ] as const) {
    out(`${label} (${list.length}):`);
    list.forEach((item) => out(`  ${arrow} ${describe(item)}`));
  }
}

function cmdList(args: string[], index: RecordsIndex): void {
  const { values } = parseArgs({
    args,
    options: {
      status: { type: "string", multiple: true },
      open: { type: "boolean", default: false },
      drift: { type: "boolean", default: false },
      mismatch: { type: "boolean", default: false },
      "ruled-out": { type: "boolean", default: false },
      limit: { type: "string" },
    },
  });

  const limit = parsePositiveInt(values.limit, 50);

  const filters = (values.status ?? [])
    .map((s) => s.split("=", 2))
    .filter((p) => p.length === 2);

  const filtered = index.records.filter(
    (r) =>
      (!values.open || r.openItems.length > 0) &&
      (!values.drift || r.driftItems.length > 0) &&
      (!values.mismatch || r.mismatchItems.length > 0) &&
      (!values["ruled-out"] || r.ruledOut.length > 0) &&
      filters.every(([f, v]) => r.status[f] === v)
  );

  out(
    `Records: ${filtered.length} of ${index.records.length} (showing ${Math.min(filtered.length, limit)})`
  );

  for (const r of filtered.slice(0, limit)) {
    out(
      `${r.element || r.stem} | ${r.path} | ${formatStatus(r.status)} | open:${r.openItems.length} drift:${r.driftItems.length} mismatch:${r.mismatchItems.length}`
    );
  }
}

function cmdValidate(args: string[], root: string, index: RecordsIndex): void {
  const { values } = parseArgs({
    args,
    options: { "fail-on-findings": { type: "boolean", default: false } },
  });

  const issues = index.records.flatMap((r) => [
    ...r.frontmatterErrors,
    ...validateRecordLinks(r, root),
  ]);

  const tsFiles = globSync(`${COMPONENTS_DIR}/**/*.ts`, { cwd: root }).map(
    (p) => p.replaceAll("\\", "/")
  );

  for (const rel of tsFiles) {
    if (index.byCode.has(rel)) {
      continue;
    }

    const content = readFileSync(join(root, rel), "utf8");

    if (definesCustomElement(content) && !isDialogComponent(rel, content)) {
      issues.push(`${rel}: defines a custom element with no .record.md`);
    }
  }

  out(
    `Checked ${index.records.length} records and ${tsFiles.length} component TS files.`
  );

  if (!issues.length) {
    out("Issues: 0 (clean)");

    return;
  }

  out(`Issues (${issues.length}):`);
  issues.forEach((i) => out(`  - ${i}`));

  if (values["fail-on-findings"]) {
    process.exit(1);
  }
}

function cmdCheckDiff(args: string[], root: string, index: RecordsIndex): void {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { "fail-on-findings": { type: "boolean", default: false } },
  });

  const base = resolveDiffBase(root, [COMPONENTS_DIR], positionals[0]);

  const raw = runGit(root, [
    "diff",
    "--no-ext-diff",
    "--no-color",
    "--name-status",
    "-M",
    base,
    "--",
    COMPONENTS_DIR,
  ]).trim();

  const touchedTs = new Map<string, string>();
  const touchedRecs = new Map<string, string>();
  const renamedFrom = new Map<string, string>();
  const removed: string[] = [];

  const track = (path: string, status: string) => {
    if (path.endsWith(".ts")) {
      touchedTs.set(path, status);
    } else if (path.endsWith(".record.md")) {
      touchedRecs.set(path, status);
    }
  };

  for (const line of raw.split("\n").filter(Boolean)) {
    const [status, pathA, pathB] = line.split("\t");

    if (status.startsWith("R")) {
      removed.push(pathA);
      renamedFrom.set(pathB, pathA);
      track(pathB, status);
    } else if (status.startsWith("C")) {
      // A copy (`diff.renames=copies`) leaves its source in place.
      track(pathB, status);
    } else if (status === "D") {
      removed.push(pathA);
    } else {
      track(pathA, status);
    }
  }

  for (const rel of listUntracked(root, [COMPONENTS_DIR])) {
    if (!touchedTs.has(rel) && !touchedRecs.has(rel)) {
      track(rel, "A");
    }
  }

  out(`Base: ${base} -> working tree`);
  out(
    `Touched under ${COMPONENTS_DIR}: ${touchedTs.size} .ts file(s), ${touchedRecs.size} .record.md file(s), ${removed.length} deleted/renamed path(s)`
  );

  const findings: string[] = [];
  const checkedMissingTs = new Set<string>();
  const orphanedTsCandidates = new Set<string>();

  const readBaseRecord = (relPath: string): ComponentRecord | undefined => {
    try {
      return parseRecord(relPath, runGit(root, ["show", `${base}:${relPath}`]));
    } catch {
      return undefined;
    }
  };

  const summaries: {
    tsPath: string;
    rec: ComponentRecord;
    updated: boolean;
    linked: string[];
  }[] = [];

  for (const [tsPath, status] of touchedTs) {
    const rec =
      index.byCode.get(tsPath) ??
      index.byPath.get(tsPath.replace(/\.ts$/, ".record.md"));

    if (!rec) {
      const abs = join(root, tsPath);

      if (existsSync(abs)) {
        const content = readFileSync(abs, "utf8");

        if (
          definesCustomElement(content) &&
          !isDialogComponent(tsPath, content)
        ) {
          checkedMissingTs.add(tsPath);
          findings.push(
            `${tsPath} (${status}): defines a custom element but has no .record.md`
          );
        }
      }

      continue;
    }

    summaries.push({
      tsPath,
      rec,
      updated: touchedRecs.has(rec.path),
      linked: [
        ...new Set([
          ...rec.related,
          ...rec.useSomethingElse,
          ...(index.reverseRelated.get(rec.path) ?? []),
          ...(index.reverseUseElse.get(rec.path) ?? []),
        ]),
      ],
    });
  }

  for (const [recPath, status] of touchedRecs) {
    const rec = index.byPath.get(recPath);

    if (!rec) {
      continue;
    }

    findings.push(...rec.frontmatterErrors, ...validateRecordLinks(rec, root));

    const prevRec =
      status === "A"
        ? undefined
        : readBaseRecord(renamedFrom.get(recPath) ?? recPath);

    for (const field of STATUS_FIELDS) {
      if (
        rec.status[field] === "approved" &&
        prevRec?.status[field] !== "approved"
      ) {
        findings.push(
          `${recPath}: sets status.${field} to approved (requires editor approval)`
        );
      }
    }

    if (prevRec) {
      const currOpen = countOpenMarkers(rec);
      const removedOpen: string[] = [];

      for (const [item, prevCount] of countOpenMarkers(prevRec)) {
        if ((currOpen.get(item) ?? 0) < prevCount) {
          removedOpen.push(item);
        }
      }

      if (removedOpen.length) {
        findings.push(
          `${recPath}: removes [open] marker (${removedOpen.join(", ")}) (requires editor approval)`
        );
      }

      const currentCode = new Set(rec.code);

      for (const codePath of prevRec.code) {
        if (codePath.endsWith(".ts") && !currentCode.has(codePath)) {
          orphanedTsCandidates.add(codePath);
        }
      }
    }
  }

  for (const path of removed) {
    for (const src of [
      ...(index.reverseRelated.get(path) ?? []),
      ...(index.reverseUseElse.get(path) ?? []),
    ]) {
      findings.push(`${src}: still links to deleted/renamed ${path}`);
    }

    const stillCode = index.byCode.get(path);

    if (stillCode) {
      findings.push(
        `${stillCode.path}: frontmatter code still points to deleted/renamed ${path}`
      );
    }

    if (path.endsWith(".record.md")) {
      const prevRec = readBaseRecord(path);

      for (const codePath of [
        ...(prevRec?.code ?? []),
        path.replace(/\.record\.md$/, ".ts"),
      ]) {
        if (codePath.endsWith(".ts")) {
          orphanedTsCandidates.add(codePath);
        }
      }
    }
  }

  for (const tsPath of orphanedTsCandidates) {
    if (
      checkedMissingTs.has(tsPath) ||
      index.byCode.has(tsPath) ||
      index.byPath.has(tsPath.replace(/\.ts$/, ".record.md"))
    ) {
      continue;
    }

    const abs = join(root, tsPath);

    if (!existsSync(abs)) {
      continue;
    }

    const content = readFileSync(abs, "utf8");

    if (definesCustomElement(content) && !isDialogComponent(tsPath, content)) {
      checkedMissingTs.add(tsPath);
      findings.push(
        `${tsPath}: surviving custom element has no .record.md after record change`
      );
    }
  }

  if (summaries.length) {
    out("Touched components with records:");

    for (const { tsPath, rec, updated, linked } of summaries) {
      out(
        `  - ${tsPath} -> ${rec.path} (record ${updated ? "updated" : "NOT updated"}; ${formatStatus(rec.status)}; open:${rec.openItems.length} drift:${rec.driftItems.length} ruled-out:${rec.ruledOut.length})`
      );

      if (rec.ruledOut.length) {
        out(`    ruled out: ${rec.ruledOut.slice(0, 3).join(" | ")}`);
      }

      if (linked.length) {
        out(
          `    related/linked (${linked.length}): ${linked.slice(0, 6).join(", ")}${linked.length > 6 ? ` (+${linked.length - 6} more)` : ""}`
        );
      }
    }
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

const USAGE = `Usage: node script/lookup/records.mts <command> [options]

Commands:
  find <tag|path|name> [--limit N]
      Find a component record and summarize status, [open]/[drift]/Mismatch, Ruled out, and links.
  related <tag|code-path|record-path>
      Show outgoing and reverse related and "Use something else" links for a record.
  check-diff [base] [--fail-on-findings]
      Audit touched src/components/ files against their records, stale links, and editor-only changes.
  list [--status field=value] [--open] [--drift] [--mismatch] [--ruled-out] [--limit N]
      Filter and list component records.
  validate [--fail-on-findings]
      Check all component records for broken links and non-dialog custom elements missing records.`;

const COMMANDS = new Map<
  string,
  (args: string[], root: string, index: RecordsIndex) => void
>([
  ["find", (args, _root, index) => cmdFind(args, index)],
  ["related", cmdRelated],
  ["check-diff", cmdCheckDiff],
  ["list", (args, _root, index) => cmdList(args, index)],
  ["validate", cmdValidate],
]);

if (isMain(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);

  if (!cmd || cmd === "-h" || cmd === "--help") {
    out(USAGE);
    process.exit(cmd ? 0 : 1);
  }

  const run = COMMANDS.get(cmd) ?? fail(`Unknown command: ${cmd}\n\n${USAGE}`);
  const root = findRepoRoot(TEMPLATE_REL, import.meta.url);
  run(args, root, loadRecordsIndex(root));
}
