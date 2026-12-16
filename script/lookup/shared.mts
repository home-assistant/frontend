/**
 * Shared CLI, filesystem, YAML frontmatter, and git diff helpers for the
 * `script/lookup/*.mts` lookup tools.
 *
 * Provides:
 * - Repo-root discovery walking upward from `process.cwd()` before falling back
 *   to the script location, so commands work from any subdirectory or worktree.
 * - Markdown frontmatter splitting (`splitFrontmatter`).
 * - Git helpers (`runGit`, `resolveDiffBase`, `gitDiffUnified`, `listUntracked`,
 *   `parseUnifiedDiff`) pinned to standard `a/` and `b/` prefixes regardless of
 *   local `diff.mnemonicPrefix` or `diff.noprefix` config.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface UnifiedFileDiff {
  addedRanges: [number, number][];
  deletedSeams: number[];
  removedLines: string[];
  addedLines: { line: number; text: string }[];
}

// Piping into `head` closes stdout early; stop quietly instead of throwing.
process.stdout.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EPIPE") {
    process.exit(0);
  }

  throw err;
});

export function out(line = ""): void {
  process.stdout.write(`${line}\n`);
}

export function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

export function isMain(metaUrl: string): boolean {
  return Boolean(
    process.argv[1] && resolve(process.argv[1]) === fileURLToPath(metaUrl)
  );
}

export function findRepoRoot(markerRelPath: string, metaUrl: string): string {
  let dir = process.cwd();

  for (;;) {
    if (existsSync(join(dir, markerRelPath))) {
      return dir;
    }

    const parent = dirname(dir);

    if (parent === dir) {
      break;
    }

    dir = parent;
  }

  const fromScript = resolve(fileURLToPath(new URL("../..", metaUrl)));

  if (existsSync(join(fromScript, markerRelPath))) {
    return fromScript;
  }

  return fail(
    `Could not locate repository root containing ${markerRelPath}. Run from inside the checkout.`
  );
}

export function parsePositiveInt(
  value: string | undefined,
  fallback: number,
  flag = "--limit"
): number {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fail(`${flag} must be a positive whole number, got "${value}".`);
  }

  return parsed;
}

export interface FrontmatterSplit {
  yamlText: string;
  body: string;
}

export function splitFrontmatter(content: string): FrontmatterSplit {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);

  if (!match) {
    return { yamlText: "", body: content };
  }

  return { yamlText: match[1], body: content.slice(match[0].length) };
}

export function runGit(root: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function listUntracked(root: string, scopePaths: string[]): string[] {
  return runGit(root, [
    "ls-files",
    "--others",
    "--exclude-standard",
    "--",
    ...scopePaths,
  ])
    .split("\n")
    .filter(Boolean);
}

export function resolveDiffBase(
  root: string,
  scopePaths: string[],
  explicitBase?: string
): string {
  if (explicitBase) {
    // Diff from the fork point, so commits that landed on the base since then
    // don't show up inverted. Unrelated or shallow history keeps the ref.
    try {
      return (
        runGit(root, ["merge-base", "HEAD", explicitBase]).trim() ||
        explicitBase
      );
    } catch {
      return explicitBase;
    }
  }

  const porcelain = runGit(root, [
    "status",
    "--porcelain",
    "--",
    ...scopePaths,
  ]).trim();

  if (porcelain.length > 0) {
    return "HEAD";
  }

  const headSha = runGit(root, ["rev-parse", "HEAD"]).trim();

  for (const ref of ["origin/dev", "dev"]) {
    try {
      const mergeBase = runGit(root, ["merge-base", "HEAD", ref]).trim();

      if (mergeBase && mergeBase !== headSha) {
        return mergeBase;
      }
    } catch {
      // Try next fallback ref.
    }
  }

  return "HEAD~1";
}

export function gitDiffUnified(
  root: string,
  base: string,
  scopePaths: string[]
): string {
  return runGit(root, [
    "diff",
    "--no-ext-diff",
    "--no-color",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    "-U0",
    base,
    "--",
    ...scopePaths,
  ]);
}

export function parseUnifiedDiff(
  diffText: string
): Map<string, UnifiedFileDiff> {
  const files = new Map<string, UnifiedFileDiff>();
  let oldFile: string | null = null;
  let newFile: string | null = null;
  let newLine = 0;
  let oldRemaining = 0;
  let newRemaining = 0;

  const ensure = (relPath: string): UnifiedFileDiff => {
    let entry = files.get(relPath);

    if (!entry) {
      entry = {
        addedRanges: [],
        deletedSeams: [],
        removedLines: [],
        addedLines: [],
      };
      files.set(relPath, entry);
    }

    return entry;
  };

  for (const rawLine of diffText.split("\n")) {
    // Inside a hunk body, every line is content even when it starts with
    // `--- ` or `+++ `, so only the hunk's line counts end it.
    if (oldRemaining > 0 || newRemaining > 0) {
      if (rawLine.startsWith("-")) {
        oldRemaining--;
        const target = oldFile ?? newFile;

        if (target) {
          ensure(target).removedLines.push(rawLine.slice(1));
        }
      } else if (rawLine.startsWith("+")) {
        newRemaining--;

        if (newFile) {
          ensure(newFile).addedLines.push({
            line: newLine,
            text: rawLine.slice(1),
          });
        }

        newLine++;
      } else if (rawLine.startsWith(" ")) {
        oldRemaining--;
        newRemaining--;
        newLine++;
      }

      continue;
    }

    if (rawLine.startsWith("--- a/")) {
      oldFile = rawLine.slice(6);
      newFile = null;
    } else if (rawLine.startsWith("--- /dev/null")) {
      oldFile = null;
      newFile = null;
    } else if (rawLine.startsWith("+++ b/")) {
      newFile = rawLine.slice(6);
      ensure(newFile);
    } else if (rawLine.startsWith("+++ /dev/null")) {
      newFile = null;

      if (oldFile) {
        ensure(oldFile);
      }
    } else if (rawLine.startsWith("@@ ")) {
      const match = rawLine.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);

      if (!match) {
        continue;
      }

      const start = Number.parseInt(match[2], 10);
      const count = match[3] !== undefined ? Number.parseInt(match[3], 10) : 1;
      oldRemaining = match[1] !== undefined ? Number.parseInt(match[1], 10) : 1;
      newRemaining = count;
      newLine = start;

      if (newFile) {
        if (count > 0) {
          ensure(newFile).addedRanges.push([start, start + count - 1]);
        } else {
          ensure(newFile).deletedSeams.push(start);
        }
      }
    }
  }

  return files;
}
