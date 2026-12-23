#!/usr/bin/env node
// Publishes the packages in packages/ to npm when a frontend release is
// published, as package-release.mts describes, with a GitHub release per
// published version that holds its changelog section. Run by the
// publish-packages job in .github/workflows/release.yaml, and with --dry-run
// by .github/workflows/packages.yaml:
//
//   node .github/scripts/publish-packages.mts [--dry-run]
//
// It reads FRONTEND_TAG, FRONTEND_PUBLISHED_AT (when the frontend release was
// published), PRERELEASE ("true" for a frontend beta), GITHUB_REPOSITORY,
// GITHUB_SHA and GH_TOKEN, and publishes with npm trusted publishing. A dry
// run plans, builds and packs like a release, and runs `npm publish
// --dry-run`, but publishes and creates nothing.
//
// Writes the "published" output: a JSON object from package name to the
// version, npm tag and Netlify alias this frontend release released, for
// deploys like Storybook, and a table of what happened to each package to the
// job summary. A package that fails doesn't stop the others: the run fails
// once the rest are done.
//
// Safe to run again: a version npm already has is not published again, and
// only its missing GitHub release is created, at the commit of this run. The
// output still holds what this frontend release published in an earlier run,
// so a deploy that failed then runs again, unless a newer frontend release
// published the package since.

import { execFileSync, spawnSync } from "node:child_process";
import {
  appendFile,
  mkdtemp,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type DistTag,
  fetchPackument,
  fetchPublishedChangelog,
  getChangelogSection,
  getUnreleasedChanges,
  isStableVersion,
  latestBeta,
  listPackages,
  planRelease,
  releaseTag,
  setPackageVersion,
  versionAlias,
  versionsPublishedSince,
  type WorkspacePackage,
} from "./package-release.mts";

interface Released {
  version: string;
  distTag: DistTag;
  // Netlify deploy alias: v1-2-3 for a stable version, "beta" for a beta
  alias: string;
}

const dryRun = process.argv.includes("--dry-run");

const requireEnv = (name: string) => {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is not set`);
  }

  return value;
};

// The job log is this script's output
const log = (message: string) => {
  // eslint-disable-next-line no-console
  console.log(message);
};

const annotate = (level: "notice" | "warning" | "error", message: string) => {
  log(`::${level}::${message}`);
};

const run = (command: string, args: string[], cwd?: string) => {
  log(`$ ${command} ${args.join(" ")}`);
  execFileSync(command, args, { cwd, stdio: "inherit" });
};

const releaseExists = (repo: string, tag: string) =>
  spawnSync("gh", ["release", "view", tag, "--repo", repo, "--json", "id"], {
    stdio: "ignore",
  }).status === 0;

// The commit of the tag of a package version, which its GitHub release made
const tagCommit = (repo: string, tag: string) =>
  execFileSync(
    "gh",
    ["api", `repos/${repo}/commits/${encodeURIComponent(tag)}`, "--jq", ".sha"],
    { encoding: "utf8", stdio: "pipe" }
  ).trim();

// Builds and packs the package as this version, and publishes it. package.json
// gets its version back afterwards, so a local dry run leaves no changes.
const publish = async (dir: string, version: string, distTag: DistTag) => {
  const manifestPath = join(dir, "package.json");
  const manifest = await readFile(manifestPath, "utf8");

  try {
    await setPackageVersion(dir, version);
    run("pnpm", ["run", "build"], dir);

    const destination = await mkdtemp(join(tmpdir(), "package-"));
    run("pnpm", ["pack", "--pack-destination", destination], dir);

    const [tarball] = (await readdir(destination)).filter((file) =>
      file.endsWith(".tgz")
    );

    run("npm", [
      "publish",
      join(destination, tarball),
      "--access",
      "public",
      "--tag",
      distTag,
      // Provenance needs the OIDC token of a release run
      ...(dryRun ? ["--dry-run"] : ["--provenance"]),
    ]);
  } finally {
    await writeFile(manifestPath, manifest);
  }
};

const createRelease = async ({
  repo,
  sha,
  tag,
  title,
  notes,
  prerelease,
}: {
  repo: string;
  sha: string;
  tag: string;
  title: string;
  notes: string;
  prerelease: boolean;
}) => {
  const notesFile = join(await mkdtemp(join(tmpdir(), "notes-")), "notes.md");
  await writeFile(notesFile, notes);

  run("gh", [
    "release",
    "create",
    tag,
    "--repo",
    repo,
    "--target",
    sha,
    "--title",
    title,
    "--notes-file",
    notesFile,
    // The frontend release stays the latest release of the repository
    "--latest=false",
    ...(prerelease ? ["--prerelease"] : []),
  ]);
};

const writeSummary = async (rows: string[][]) => {
  const lines = [
    `## npm packages${dryRun ? " (dry run)" : ""}`,
    "",
    "| Package | Version | npm tag | Result |",
    "| --- | --- | --- | --- |",
    ...rows.map((cells) => `| ${cells.join(" | ")} |`),
    "",
  ];

  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
  } else {
    log(lines.join("\n"));
  }
};

const main = async () => {
  const frontendTag = requireEnv("FRONTEND_TAG");
  // A dry run has no release, so nothing on npm was published by it
  const releasedAt = dryRun
    ? new Date().toISOString()
    : requireEnv("FRONTEND_PUBLISHED_AT");
  const prerelease = process.env.PRERELEASE === "true";
  const repo = process.env.GITHUB_REPOSITORY || "home-assistant/frontend";
  const sha =
    process.env.GITHUB_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

  const released: Record<string, Released> = {};
  const rows: string[][] = [];
  let failed = false;

  const release = async (pkg: WorkspacePackage) => {
    const skip = (reason: string, level?: "notice" | "warning") => {
      rows.push([pkg.name, pkg.version, "", reason]);

      if (level) {
        annotate(level, `${pkg.name}: ${reason}`);
      }
    };

    const changes = pkg.changelog
      ? getChangelogSection(pkg.changelog, pkg.version)
      : undefined;

    if (!isStableVersion(pkg.version) || changes === undefined) {
      skip(
        `Not released: ${pkg.version} was not set by script/version_bump.js, which gives a version like 1.2.3 its own changelog section`,
        "notice"
      );
      return;
    }

    // version_bump.js leaves changes here when it can't read the package from
    // npm. The package has their code, so releasing it as this version would
    // leave them out of the release notes, and could put breaking changes in a
    // patch version.
    if (pkg.changelog && getUnreleasedChanges(pkg.changelog)) {
      skip(
        "Not released: it has changes under Unreleased that script/version_bump.js gave no version. The next version bump does, and the frontend release after it releases them",
        "warning"
      );
      return;
    }

    const packument = await fetchPackument(pkg.name);

    // npm trusted publishing is set up per package, which has to exist first
    const notOnNpm =
      "Not on npm yet: publish a first version by hand, like 0.0.0-stage, and set up trusted publishing for .github/workflows/release.yaml";

    if (!packument && !dryRun) {
      skip(`Not released. ${notOnNpm}`, "warning");
      return;
    }

    // A dry run still builds and packs a package that isn't on npm yet
    const publishedVersions = Object.keys(packument?.versions ?? {});
    const publishedSinceRelease = versionsPublishedSince(packument, releasedAt);
    const latest = latestBeta(pkg.version, publishedVersions);
    const latestChangelog =
      packument && prerelease && latest
        ? await fetchPublishedChangelog(packument, latest)
        : undefined;

    const plan = planRelease({
      version: pkg.version,
      publishedVersions,
      publishedSinceRelease,
      prerelease,
      changes,
      latestBetaChanges: latestChangelog
        ? getChangelogSection(latestChangelog, pkg.version)
        : undefined,
    });

    if (!plan) {
      skip("Already released as stable");
      return;
    }

    const output: Released = {
      version: plan.version,
      distTag: plan.distTag,
      alias:
        plan.distTag === "latest" ? versionAlias(plan.version) : plan.distTag,
    };
    const tag = releaseTag(pkg.name, plan.version);

    if (plan.supersededBy && !publishedVersions.includes(plan.version)) {
      skip(
        `Not released: a newer frontend release published ${plan.supersededBy} under ${plan.distTag} since this one, and ${plan.version} would move ${plan.distTag} back to older code`,
        "notice"
      );
      return;
    }

    if (!plan.publish && releaseExists(repo, tag)) {
      // Published by this frontend release in an earlier run, and still what
      // the npm tag points at. When this release failed, a newer one can have
      // published the same version with more changes, from another commit.
      if (!plan.supersededBy && tagCommit(repo, tag) === sha) {
        released[pkg.name] = output;
      }

      rows.push([pkg.name, plan.version, plan.distTag, "Already released"]);
      return;
    }

    if (plan.heldBack) {
      annotate("warning", `${pkg.name}: ${plan.heldBack}`);
    }

    const action = plan.publish
      ? `${dryRun ? "Would be published" : "Published"}, with a GitHub release`
      : `${dryRun ? "Would get its" : "Created its"} missing GitHub release`;

    if (plan.publish) {
      await publish(pkg.dir, plan.version, plan.distTag);
    }

    if (!dryRun) {
      await createRelease({
        repo,
        sha,
        tag,
        title: `${pkg.name} ${plan.version}`,
        notes: `Released with Home Assistant frontend [${frontendTag}](https://github.com/${repo}/releases/tag/${frontendTag}).\n\n${changes}\n`,
        prerelease: plan.distTag !== "latest",
      });

      if (!plan.supersededBy) {
        released[pkg.name] = output;
      }
    }

    rows.push([
      pkg.name,
      plan.version,
      plan.distTag,
      [action, plan.heldBack, packument ? undefined : notOnNpm]
        .filter(Boolean)
        .map((part) => part?.replace(/\.$/, ""))
        .join(". ") + ".",
    ]);
  };

  for (const pkg of await listPackages(process.cwd())) {
    if (pkg.private) {
      continue;
    }

    try {
      // eslint-disable-next-line no-await-in-loop
      await release(pkg);
    } catch (err) {
      failed = true;
      const message = err instanceof Error ? err.message : String(err);
      annotate("error", `${pkg.name}: ${message}`);
      rows.push([pkg.name, pkg.version, "", `Failed: ${message}`]);
    }
  }

  await writeSummary(rows);

  const output = `published=${JSON.stringify(released)}\n`;

  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, output);
  } else {
    process.stdout.write(output);
  }

  if (failed) {
    throw new Error("Not every package was released, see the errors above");
  }
};

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exitCode = 1;
});
