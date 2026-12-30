// Release logic for the npm packages in packages/, which are released with
// the frontend:
//
// - script/version_bump.js moves the changes under "## Unreleased" in a
//   package's CHANGELOG.md to a version, and sets that version (always
//   x.y.z) in its package.json. A package with nothing under Unreleased keeps
//   its version. rc is merged into dev with `git merge -s ours`, so dev
//   doesn't get what rc released: the bump takes that from npm.
// - publish-packages.mts runs when a frontend release is published. A frontend
//   pre-release publishes x.y.z-beta.N under the npm tag "beta", a stable one
//   publishes x.y.z under "latest".
//
// Pure functions live here so they can be tested; the file and network access
// is at the bottom.

import { execFileSync } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const UNRELEASED = "Unreleased";

export const BETA = "beta";

// Under "## Unreleased", a "### Breaking changes" heading makes the release a
// major version from 1.0.0 on. Before that, breaking changes are minor
// versions, as semver allows for 0.x.
const BREAKING_CHANGES = /^### Breaking changes\s*$/im;

const STABLE_VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

export type Increment = "major" | "minor" | "patch";

export type DistTag = "latest" | typeof BETA;

interface Section {
  title: string;
  body: string;
}

interface Changelog {
  intro: string;
  sections: Section[];
}

// Splits a changelog in the text before the first "## " heading and a section
// per "## " heading, with its body trimmed
const parseChangelog = (changelog: string): Changelog => {
  const intro: string[] = [];
  const sections: { title: string; lines: string[] }[] = [];

  for (const line of changelog.split("\n")) {
    if (line.startsWith("## ")) {
      sections.push({ title: line.slice(3).trim(), lines: [] });
    } else if (sections.length > 0) {
      sections[sections.length - 1].lines.push(line);
    } else {
      intro.push(line);
    }
  }

  return {
    intro: intro.join("\n").trim(),
    sections: sections.map(({ title, lines }) => ({
      title,
      body: lines.join("\n").trim(),
    })),
  };
};

const serializeChangelog = ({ intro, sections }: Changelog) =>
  [
    intro,
    ...sections.map(({ title, body }) =>
      body ? `## ${title}\n\n${body}` : `## ${title}`
    ),
  ]
    .filter(Boolean)
    .join("\n\n") + "\n";

// The body of the "## <title>" section, or undefined when there is none
export const getChangelogSection = (changelog: string, title: string) =>
  parseChangelog(changelog).sections.find((section) => section.title === title)
    ?.body;

export const getUnreleasedChanges = (changelog: string) =>
  getChangelogSection(changelog, UNRELEASED) ?? "";

export const hasBreakingChanges = (changes: string) =>
  BREAKING_CHANGES.test(changes);

const LIST_ITEM = /^[-*] /;

// Whether text ends with a list that the next text continues, so joining them
// keeps one list instead of two
const continuesList = (text: string, next: string) =>
  LIST_ITEM.test(text.split(/\n\s*\n/).pop() ?? "") &&
  LIST_ITEM.test(next.split(/\n\s*\n/)[0]);

// Moves the changes under "## Unreleased" to "## <version>", which is added
// below it, or which they are added to the top of when it exists. "## Unreleased"
// stays, empty, for the next changes.
export const releaseChangelog = (changelog: string, version: string) => {
  const parsed = parseChangelog(changelog);
  const unreleased = parsed.sections.find(
    (section) => section.title === UNRELEASED
  );

  if (!unreleased?.body) {
    throw new Error("The changelog has no changes under ## Unreleased");
  }

  const changes = unreleased.body;
  unreleased.body = "";

  const existing = parsed.sections.find((section) => section.title === version);

  if (existing) {
    existing.body = existing.body
      ? `${changes}${continuesList(changes, existing.body) ? "\n" : "\n\n"}${existing.body}`
      : changes;
  } else {
    parsed.sections.splice(parsed.sections.indexOf(unreleased) + 1, 0, {
      title: version,
      body: changes,
    });
  }

  return serializeChangelog(parsed);
};

const normalizeItem = (lines: string[]) =>
  lines.join(" ").replace(/\s+/g, " ").trim();

interface Block {
  lines: string[];
  item: boolean;
}

// The lines of a changelog section, with each top-level list item and its
// indented lines as one block
const parseBlocks = (body: string) => {
  const blocks: Block[] = [];

  for (const line of body.split("\n")) {
    const last = blocks[blocks.length - 1];

    if (LIST_ITEM.test(line)) {
      blocks.push({ lines: [line], item: true });
    } else if (last?.item && /^\s+\S/.test(line)) {
      last.lines.push(line);
    } else {
      blocks.push({ lines: [line], item: false });
    }
  }

  return blocks;
};

// The level of a heading in a changelog section, like 3 for "### Fixes"
const headingLevel = (line: string) => line.match(/^(#{3,6}) /)?.[1].length;

// Removes the list items in a set from a changelog section, and a heading that
// has nothing left under it. A heading with other text under it stays, like a
// breaking change that is written as a paragraph.
const removeItems = (body: string, remove: Set<string>) => {
  const kept: Block[] = [];
  // The next line with text that is kept
  let next: string | undefined;

  // From the end, so a heading with only empty headings under it goes too
  for (const block of parseBlocks(body).reverse()) {
    const [line] = block.lines;
    const level = headingLevel(line);

    if (
      (block.item && remove.has(normalizeItem(block.lines))) ||
      (level && (!next || (headingLevel(next) ?? Infinity) <= level))
    ) {
      continue;
    }

    if (line.trim()) {
      next = line;
    }

    kept.unshift(block);
  }

  return kept
    .flatMap((block) => block.lines)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

// The text of each top-level list item in a changelog section
const listItems = (body: string) =>
  parseBlocks(body)
    .filter((block) => block.item)
    .map((block) => normalizeItem(block.lines));

// rc is merged into dev with `git merge -s ours`, so the version sections of
// dev stay as they were at the beta cut, and a fix that rc released stays
// under "## Unreleased" in dev. The changelog of the newest version on npm
// has what rc released: its version sections replace those of the local
// changelog, and the entries rc added to them are taken out of
// "## Unreleased". Local version sections that npm doesn't have, like one
// that only has betas, stay on top.
export const syncReleasedChangelog = (changelog: string, released: string) => {
  const local = parseChangelog(changelog);
  const releasedSections = parseChangelog(released).sections.filter(
    (section) => section.title !== UNRELEASED
  );
  const releasedTitles = new Set(
    releasedSections.map((section) => section.title)
  );
  const localItems = new Map(
    local.sections.map((section) => [
      section.title,
      new Set(listItems(section.body)),
    ])
  );
  // Only what rc added: an entry under Unreleased with the same text as an
  // older one, like "- Bugs fixed.", is a new change
  const addedByRc = new Set(
    releasedSections.flatMap((section) =>
      listItems(section.body).filter(
        (item) => !localItems.get(section.title)?.has(item)
      )
    )
  );

  const unreleased = local.sections.find(
    (section) => section.title === UNRELEASED
  );

  return serializeChangelog({
    intro: local.intro,
    sections: [
      ...(unreleased
        ? [
            {
              title: UNRELEASED,
              body: removeItems(unreleased.body, addedByRc),
            },
          ]
        : []),
      ...local.sections.filter(
        (section) =>
          section.title !== UNRELEASED && !releasedTitles.has(section.title)
      ),
      ...releasedSections,
    ],
  });
};

const parseStableVersion = (version: string) => {
  const match = version.match(STABLE_VERSION);

  if (!match) {
    throw new Error(`${version} is not a stable version like 1.2.3`);
  }

  return match.slice(1).map(Number) as [number, number, number];
};

export const isStableVersion = (version: string) =>
  STABLE_VERSION.test(version);

const compareStableVersions = (a: string, b: string) => {
  const left = parseStableVersion(a);
  const right = parseStableVersion(b);
  const index = left.findIndex((part, i) => part !== right[i]);

  return index === -1 ? 0 : left[index] - right[index];
};

// The newest version on npm without a beta suffix, if any
export const newestStableVersion = (publishedVersions: Iterable<string>) => {
  let newest: string | undefined;

  for (const version of publishedVersions) {
    if (
      isStableVersion(version) &&
      (!newest || compareStableVersions(version, newest) > 0)
    ) {
      newest = version;
    }
  }

  return newest;
};

export const incrementVersion = (version: string, increment: Increment) => {
  const [major, minor, patch] = parseStableVersion(version);

  switch (increment) {
    case "major":
      return `${major + 1}.0.0`;
    case "minor":
      return `${major}.${minor + 1}.0`;
    default:
      return `${major}.${minor}.${patch + 1}`;
  }
};

interface NextVersionOptions {
  // The version in package.json
  version: string;
  // Every version on npm
  publishedVersions: Iterable<string>;
  // A new frontend release cycle, like 20261223.0 after 20261125.7, rather
  // than a patch release in the same cycle
  newCycle: boolean;
  // The changes to release have a "### Breaking changes" heading
  breaking: boolean;
}

const INCREMENTS: Increment[] = ["patch", "minor", "major"];

// The version to release a package's Unreleased changes as: a minor version
// for a new frontend release cycle and a patch version otherwise. Breaking
// changes never go in a patch version: they get a minor version before 1.0.0
// and a major version from then on.
//
// Until the current version is published without a beta suffix, the changes
// are added to it, so a fix during the frontend beta goes into the next beta
// of the same version. It only moves up when the changes need more, like
// breaking changes for a patch version.
export const nextVersion = ({
  version,
  publishedVersions,
  newCycle,
  breaking,
}: NextVersionOptions) => {
  // Versions from before this process, like 0.1.0-beta.0, continue as the
  // version they were a beta of
  let current = version.split("-")[0];

  // rc is merged into dev with `git merge -s ours`, so npm can have a newer
  // version than dev, released from rc
  const newest = newestStableVersion(publishedVersions);

  if (newest && compareStableVersions(newest, current) > 0) {
    current = newest;
  }

  const [major, minor, patch] = parseStableVersion(current);
  const released = new Set(publishedVersions).has(current);

  // How the current version was reached from the last released one, and the
  // major version of that one
  const applied: Increment = patch ? "patch" : minor ? "minor" : "major";
  const baseMajor = released || applied !== "major" ? major : major - 1;

  const needed: Increment = breaking
    ? baseMajor > 0
      ? "major"
      : "minor"
    : newCycle
      ? "minor"
      : "patch";

  if (!released && INCREMENTS.indexOf(applied) >= INCREMENTS.indexOf(needed)) {
    return current;
  }

  return incrementVersion(current, needed);
};

const BETA_NUMBER = (version: string) =>
  new RegExp(`^${version.replaceAll(".", "\\.")}-${BETA}\\.(\\d+)$`);

// The newest x.y.z-beta.N on npm, if any
export const latestBeta = (
  version: string,
  publishedVersions: Iterable<string>
) => {
  const pattern = BETA_NUMBER(version);
  let latest: number | undefined;

  for (const published of publishedVersions) {
    const number = published.match(pattern)?.[1];

    if (number !== undefined && (latest === undefined || +number > latest)) {
      latest = +number;
    }
  }

  return latest === undefined ? undefined : `${version}-${BETA}.${latest}`;
};

export const nextBeta = (
  version: string,
  publishedVersions: Iterable<string>
) => {
  const latest = latestBeta(version, publishedVersions);

  return `${version}-${BETA}.${latest ? Number(latest.split(".").pop()) + 1 : 0}`;
};

export interface PlannedRelease {
  version: string;
  distTag: DistTag;
  // False when npm already has this version, like when a release is run
  // again after its GitHub release failed
  publish: boolean;
  // Why a stable frontend release publishes a beta instead
  heldBack?: string;
  // A newer version on npm: a newer stable version, or what a newer frontend
  // release published under the same npm tag. Publishing, or deploying
  // Storybook, would go back to older code.
  supersededBy?: string;
}

interface PlanReleaseOptions {
  // The version in package.json, like 1.2.3
  version: string;
  // Every version on npm
  publishedVersions: Iterable<string>;
  // The versions on npm that were published since the frontend release was
  // published, oldest first: by this release itself, like when it runs again,
  // or by a newer frontend release
  publishedSinceRelease?: Iterable<string>;
  // The frontend release is a pre-release (beta)
  prerelease: boolean;
  // The changelog section of the version, in the package and in the newest
  // beta of the version on npm
  changes: string;
  latestBetaChanges?: string;
}

// What a frontend release publishes of a package: a beta when the frontend
// release is a pre-release, unless the newest beta already has these
// changes, and the stable version otherwise. Undefined when there is nothing
// to release.
//
// A new minor or major version is only published as stable once it has a
// beta from an earlier frontend release. The pre-release checkbox of a
// frontend release is set by hand and has been missed on a beta before, and a
// stable version on npm can't be taken back, while a beta too many is
// harmless: the stable version then follows with the next stable frontend
// release.
//
// A frontend release that runs again after a newer one published under the
// same npm tag publishes nothing, like a beta release that is run again when
// the next beta is out. Neither does a version older than the newest stable one:
// dev keeps 1.2.0 when a breaking change made it 2.0.0 in rc, until it has
// changes of its own to release.
export const planRelease = (
  options: PlanReleaseOptions
): PlannedRelease | undefined => {
  const plan = planVersion(options);

  if (!plan) {
    return undefined;
  }

  const newest = newestStableVersion(options.publishedVersions);

  if (newest && compareStableVersions(newest, options.version) > 0) {
    return { ...plan, publish: false, supersededBy: newest };
  }

  // A release publishes one version of a package, so what came under the same
  // tag after it, or instead of it, is from a newer frontend release
  const since = [...(options.publishedSinceRelease ?? [])];
  const supersededBy = since
    .slice(since.indexOf(plan.version) + 1)
    .find(
      (version) => isStableVersion(version) === (plan.distTag === "latest")
    );

  return supersededBy ? { ...plan, publish: false, supersededBy } : plan;
};

const planVersion = ({
  version,
  publishedVersions,
  publishedSinceRelease = [],
  prerelease,
  changes,
  latestBetaChanges,
}: PlanReleaseOptions): PlannedRelease | undefined => {
  const published = new Set(publishedVersions);

  const latest = latestBeta(version, published);

  if (!prerelease) {
    if (published.has(version) || parseStableVersion(version)[2]) {
      return { version, distTag: "latest", publish: !published.has(version) };
    }

    if (latest && !new Set(publishedSinceRelease).has(latest)) {
      return { version, distTag: "latest", publish: true };
    }

    const heldBack = `${version} has no beta from an earlier frontend release yet, so this release publishes one under ${BETA}. ${version} itself comes with the next frontend release that isn't a pre-release.`;

    // This release published the beta already, and runs again
    if (latest) {
      return { version: latest, distTag: BETA, publish: false, heldBack };
    }

    return {
      version: nextBeta(version, published),
      distTag: BETA,
      publish: true,
      heldBack,
    };
  }

  // Already stable: version_bump.js gives new changes a new version
  if (published.has(version)) {
    return undefined;
  }

  if (latest && latestBetaChanges === changes) {
    return { version: latest, distTag: BETA, publish: false };
  }

  return {
    version: nextBeta(version, published),
    distTag: BETA,
    publish: true,
  };
};

// The tag and GitHub release of a published package version
export const releaseTag = (name: string, version: string) =>
  `${name}@${version}`;

// A name for a version that Netlify accepts as a deploy alias, like v1-2-3
export const versionAlias = (version: string) =>
  `v${version.replace(/[^0-9a-z]+/gi, "-").toLowerCase()}`;

export interface WorkspacePackage {
  dir: string;
  name: string;
  version: string;
  private: boolean;
  changelog?: string;
}

const readOptional = async (path: string) => {
  try {
    return await readFile(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }

    throw err;
  }
};

export const listPackages = async (
  root: string
): Promise<WorkspacePackage[]> => {
  const packagesDir = join(root, "packages");
  const entries = await readdir(packagesDir, { withFileTypes: true });
  const packages: WorkspacePackage[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    const dir = join(packagesDir, entry.name);
    // eslint-disable-next-line no-await-in-loop
    const manifest = await readOptional(join(dir, "package.json"));

    if (!manifest) {
      continue;
    }

    const pkg = JSON.parse(manifest);

    packages.push({
      dir,
      name: pkg.name,
      version: pkg.version,
      private: Boolean(pkg.private),
      // eslint-disable-next-line no-await-in-loop
      changelog: await readOptional(join(dir, "CHANGELOG.md")),
    });
  }

  return packages;
};

// Sets the version in a package.json, changing nothing else in the file
export const setPackageVersion = async (dir: string, version: string) => {
  const path = join(dir, "package.json");
  const manifest = await readFile(path, "utf8");
  const updated = manifest.replace(
    /^(\s*"version":\s*)"[^"]*"/m,
    `$1"${version}"`
  );

  if (updated === manifest && JSON.parse(manifest).version !== version) {
    throw new Error(`Could not set the version in ${path}`);
  }

  await writeFile(path, updated);
};

export interface Packument {
  versions: Record<string, { dist: { tarball: string } }>;
  // When each version was published, as an ISO date
  time?: Record<string, string>;
}

// The versions on npm that were published at or after a date, oldest first
export const versionsPublishedSince = (
  packument: Packument | undefined,
  since: string
) => {
  const publishedAt = (version: string) =>
    Date.parse(packument?.time?.[version] ?? "");

  return Object.keys(packument?.versions ?? {})
    .filter((version) => publishedAt(version) >= Date.parse(since))
    .sort((a, b) => publishedAt(a) - publishedAt(b));
};

// The registry document of a package, or undefined when npm doesn't know it
export const fetchPackument = async (
  name: string
): Promise<Packument | undefined> => {
  const url = `https://registry.npmjs.org/${encodeURIComponent(name)}`;
  const response = await fetch(url);

  if (response.status === 404) {
    return undefined;
  }

  if (!response.ok) {
    throw new Error(
      `Request to ${url} failed: ${response.status} ${response.statusText}`
    );
  }

  return (await response.json()) as Packument;
};

const PUBLISHED_CHANGELOG = "package/CHANGELOG.md";

// The CHANGELOG.md in the tarball of a version on npm, or undefined when the
// tarball has none
export const fetchPublishedChangelog = async (
  packument: Packument,
  version: string
) => {
  const url = packument.versions[version]?.dist.tarball;

  if (!url) {
    return undefined;
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Request to ${url} failed: ${response.status}`);
  }

  const archive = Buffer.from(await response.arrayBuffer());
  // Fails with tar's error for a download that broke off or a broken archive
  const tar = (args: string[]) =>
    execFileSync("tar", args, {
      input: archive,
      encoding: "utf8",
      stdio: "pipe",
    });

  // Listing reads the whole archive, so it fails when the archive is broken
  if (!tar(["-tzf", "-"]).split("\n").includes(PUBLISHED_CHANGELOG)) {
    return undefined;
  }

  return tar(["-xzOf", "-", PUBLISHED_CHANGELOG]);
};

export interface ReleasedPackage {
  name: string;
  version: string;
}

// Releases the Unreleased changes of every package that has them: moves them
// in its changelog and sets the version in its package.json. Used by
// script/version_bump.js.
export const releasePackages = async ({
  root,
  newCycle,
}: {
  root: string;
  newCycle: boolean;
}): Promise<ReleasedPackage[]> => {
  const released: ReleasedPackage[] = [];

  for (const pkg of await listPackages(root)) {
    if (pkg.private || !pkg.changelog || !getUnreleasedChanges(pkg.changelog)) {
      continue;
    }

    let packument: Packument | undefined;
    let releasedChangelog: string | undefined;

    // Without npm the version can't be picked. The frontend release goes
    // ahead, and the package's changes stay under Unreleased for the next one:
    // publish-packages.mts doesn't release a package that has any.
    try {
      // eslint-disable-next-line no-await-in-loop
      packument = await fetchPackument(pkg.name);
      const newest = newestStableVersion(
        Object.keys(packument?.versions ?? {})
      );
      releasedChangelog =
        packument && newest
          ? // eslint-disable-next-line no-await-in-loop
            await fetchPublishedChangelog(packument, newest)
          : undefined;
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(
        `Skipped ${pkg.name}: could not read it from npm, so its changes stay under Unreleased for the next release.`,
        err
      );
      continue;
    }

    const publishedVersions = Object.keys(packument?.versions ?? {});
    const changelog = releasedChangelog
      ? syncReleasedChangelog(pkg.changelog, releasedChangelog)
      : pkg.changelog;
    const changes = getUnreleasedChanges(changelog);
    const changelogPath = join(pkg.dir, "CHANGELOG.md");

    // Everything under Unreleased was released from rc already
    if (!changes) {
      // eslint-disable-next-line no-await-in-loop
      await writeFile(changelogPath, changelog);
      continue;
    }

    const version = nextVersion({
      version: pkg.version,
      publishedVersions,
      newCycle,
      breaking: hasBreakingChanges(changes),
    });

    // eslint-disable-next-line no-await-in-loop
    await writeFile(changelogPath, releaseChangelog(changelog, version));
    // eslint-disable-next-line no-await-in-loop
    await setPackageVersion(pkg.dir, version);
    released.push({ name: pkg.name, version });
  }

  return released;
};
