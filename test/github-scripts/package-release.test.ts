/**
 * @vitest-environment node
 */

// A wrong version here is published to npm, where it can't be taken back,
// so these cover how changelogs and versions decide each package release.

import { describe, expect, it } from "vitest";
import {
  changedPackageSources,
  hasNewUnreleasedChanges,
} from "../../.github/scripts/check-package-changelogs.mts";
import {
  getUnreleasedChanges,
  nextVersion,
  planRelease,
  releaseChangelog,
  syncReleasedChangelog,
  versionAlias,
  versionsPublishedSince,
} from "../../.github/scripts/package-release.mts";

const CHANGELOG = `# Changelog

## Unreleased

- \`hac-input\`: text field.
- \`hac-textarea\`: text field for text over several lines.

## 0.1.0-beta.0

First beta release.

- \`hac-card\`: card.
`;

describe("releaseChangelog", () => {
  it("moves the unreleased changes to a new version below Unreleased", () => {
    expect(releaseChangelog(CHANGELOG, "0.1.0")).toBe(`# Changelog

## Unreleased

## 0.1.0

- \`hac-input\`: text field.
- \`hac-textarea\`: text field for text over several lines.

## 0.1.0-beta.0

First beta release.

- \`hac-card\`: card.
`);
  });

  it("adds the changes to the top of an existing version", () => {
    const released = releaseChangelog(CHANGELOG, "0.1.0");
    const fixed = released.replace(
      "## Unreleased\n",
      "## Unreleased\n\n- `hac-input`: fix the label.\n"
    );

    expect(releaseChangelog(fixed, "0.1.0")).toBe(`# Changelog

## Unreleased

## 0.1.0

- \`hac-input\`: fix the label.
- \`hac-input\`: text field.
- \`hac-textarea\`: text field for text over several lines.

## 0.1.0-beta.0

First beta release.

- \`hac-card\`: card.
`);
  });

  it("refuses a changelog without unreleased changes", () => {
    const released = releaseChangelog(CHANGELOG, "0.1.0");

    expect(getUnreleasedChanges(released)).toBe("");
    expect(() => releaseChangelog(released, "0.1.1")).toThrow();
  });
});

describe("syncReleasedChangelog", () => {
  it("takes what rc released from the changelog on npm", () => {
    const local = [
      "# Changelog",
      "",
      "## Unreleased",
      "",
      "- `hac-input`: text field.",
      "- `hac-card`: fix the footer",
      "  spacing.",
      "",
      "### Breaking changes",
      "",
      "- `hac-popover`: rename `open` to `opened`.",
      "",
      "## 0.2.0",
      "",
      "- `hac-card`: card.",
      "",
    ].join("\n");
    const released = [
      "# Changelog",
      "",
      "## Unreleased",
      "",
      "## 0.3.0",
      "",
      "### Breaking changes",
      "",
      "- `hac-popover`: rename `open` to `opened`.",
      "",
      "## 0.2.1",
      "",
      "- `hac-card`: fix the footer spacing.",
      "",
      "## 0.2.0",
      "",
      "- `hac-spinner`: fix the size.",
      "- `hac-card`: card.",
      "",
    ].join("\n");

    expect(syncReleasedChangelog(local, released)).toBe(
      [
        "# Changelog",
        "",
        "## Unreleased",
        "",
        "- `hac-input`: text field.",
        "",
        "## 0.3.0",
        "",
        "### Breaking changes",
        "",
        "- `hac-popover`: rename `open` to `opened`.",
        "",
        "## 0.2.1",
        "",
        "- `hac-card`: fix the footer spacing.",
        "",
        "## 0.2.0",
        "",
        "- `hac-spinner`: fix the size.",
        "- `hac-card`: card.",
        "",
      ].join("\n")
    );
  });

  it("keeps a version that npm only has betas of", () => {
    const local =
      "# Changelog\n\n## Unreleased\n\n- Fix.\n\n## 0.3.0\n\n- New.\n\n## 0.2.0\n\n- Old.\n";
    const released = "# Changelog\n\n## Unreleased\n\n## 0.2.0\n\n- Old.\n";

    expect(syncReleasedChangelog(local, released)).toBe(local);
  });

  // Without its heading, a breaking change would go in a patch version
  it.each([
    ["a paragraph", "`open` is now `opened`."],
    ["a numbered list", "1. `open` is now `opened`."],
    ["a smaller heading", "#### `hac-popover`\n\n- `open` is now `opened`."],
  ])("keeps a heading with %s under it", (_, change) => {
    const local = `# Changelog\n\n## Unreleased\n\n### Breaking changes\n\n${change}\n\n### Fixes\n\n- Fix.\n\n## 0.2.0\n\n- Old.\n`;
    const released = "# Changelog\n\n## Unreleased\n\n## 0.2.0\n\n- Old.\n";

    expect(syncReleasedChangelog(local, released)).toBe(local);
  });

  it("removes headings that have nothing left under them", () => {
    const local =
      "# Changelog\n\n## Unreleased\n\n### Breaking changes\n\n#### `hac-popover`\n\n- `open` is now `opened`.\n\n### Fixes\n\n- Fix.\n";
    const released =
      "# Changelog\n\n## Unreleased\n\n## 0.3.0\n\n- `open` is now `opened`.\n";

    expect(syncReleasedChangelog(local, released)).toBe(
      "# Changelog\n\n## Unreleased\n\n### Fixes\n\n- Fix.\n\n## 0.3.0\n\n- `open` is now `opened`.\n"
    );
  });

  it("keeps a new entry with the same text as an older one", () => {
    const local =
      "# Changelog\n\n## Unreleased\n\n- Bugs fixed.\n\n## 0.2.0\n\n- Bugs fixed.\n";
    const released =
      "# Changelog\n\n## Unreleased\n\n## 0.2.0\n\n- Bugs fixed.\n";

    expect(syncReleasedChangelog(local, released)).toBe(local);
  });
});

describe("nextVersion", () => {
  const options = { newCycle: true, breaking: false };

  it("continues a beta from before this process as its version", () => {
    expect(
      nextVersion({
        ...options,
        version: "0.1.0-beta.0",
        publishedVersions: ["0.0.0-stage", "0.1.0-beta.0"],
      })
    ).toBe("0.1.0");
  });

  it("keeps a version that only has betas", () => {
    expect(
      nextVersion({
        ...options,
        newCycle: false,
        version: "0.2.0",
        publishedVersions: ["0.1.0", "0.2.0-beta.0"],
      })
    ).toBe("0.2.0");
  });

  it("starts a minor version for a new cycle and a patch version otherwise", () => {
    const publishedVersions = ["0.2.0-beta.0", "0.2.0"];

    expect(
      nextVersion({ ...options, version: "0.2.0", publishedVersions })
    ).toBe("0.3.0");
    expect(
      nextVersion({
        ...options,
        newCycle: false,
        version: "0.2.0",
        publishedVersions,
      })
    ).toBe("0.2.1");
    // A new cycle doesn't go out as a patch version that only has a beta
    expect(
      nextVersion({
        ...options,
        version: "0.2.1",
        publishedVersions: [...publishedVersions, "0.2.1-beta.0"],
      })
    ).toBe("0.3.0");
  });

  it("continues from a newer version that rc released", () => {
    expect(
      nextVersion({
        ...options,
        version: "0.2.0",
        publishedVersions: ["0.2.0", "0.2.1", "0.3.0-beta.0", "0.3.0"],
      })
    ).toBe("0.4.0");
  });

  it("never puts breaking changes in a patch version", () => {
    const sameCycle = { newCycle: false, breaking: true };

    // Released, in the same cycle
    expect(
      nextVersion({
        ...sameCycle,
        version: "0.2.0",
        publishedVersions: ["0.2.0"],
      })
    ).toBe("0.3.0");
    // A patch version that only has a beta
    expect(
      nextVersion({
        ...sameCycle,
        version: "0.2.1",
        publishedVersions: ["0.2.0", "0.2.1-beta.0"],
      })
    ).toBe("0.3.0");
    // A minor version that only has a beta, from 1.0.0 on
    expect(
      nextVersion({
        ...sameCycle,
        version: "1.3.0",
        publishedVersions: ["1.2.0", "1.3.0-beta.0"],
      })
    ).toBe("2.0.0");
    // A major version that only has a beta has room for them
    expect(
      nextVersion({
        ...sameCycle,
        version: "2.0.0",
        publishedVersions: ["1.3.0", "2.0.0-beta.0"],
      })
    ).toBe("2.0.0");
  });

  it("makes breaking changes a major version only from 1.0.0 on", () => {
    expect(
      nextVersion({
        ...options,
        breaking: true,
        version: "0.2.0",
        publishedVersions: ["0.2.0"],
      })
    ).toBe("0.3.0");
    expect(
      nextVersion({
        ...options,
        breaking: true,
        version: "1.2.3",
        publishedVersions: ["1.2.3"],
      })
    ).toBe("2.0.0");
  });
});

describe("planRelease", () => {
  const changes = "- `hac-input`: text field.";

  it("publishes the stable version for a stable frontend release", () => {
    expect(
      planRelease({
        version: "0.2.0",
        publishedVersions: ["0.2.0-beta.1"],
        prerelease: false,
        changes,
      })
    ).toEqual({ version: "0.2.0", distTag: "latest", publish: true });
  });

  it("publishes a beta first when a new version has none", () => {
    expect(
      planRelease({
        version: "0.3.0",
        publishedVersions: ["0.2.0"],
        prerelease: false,
        changes,
      })
    ).toMatchObject({
      version: "0.3.0-beta.0",
      distTag: "beta",
      publish: true,
    });
  });

  it("keeps the beta it published when it runs again", () => {
    expect(
      planRelease({
        version: "0.3.0",
        publishedVersions: ["0.2.0", "0.3.0-beta.0"],
        publishedSinceRelease: ["0.3.0-beta.0"],
        prerelease: false,
        changes,
      })
    ).toMatchObject({
      version: "0.3.0-beta.0",
      distTag: "beta",
      publish: false,
    });
  });

  it("publishes a patch version as stable without a beta", () => {
    expect(
      planRelease({
        version: "0.2.1",
        publishedVersions: ["0.2.0"],
        prerelease: false,
        changes,
      })
    ).toEqual({ version: "0.2.1", distTag: "latest", publish: true });
  });

  it("does not publish a stable version npm already has", () => {
    expect(
      planRelease({
        version: "0.2.0",
        publishedVersions: ["0.2.0"],
        prerelease: false,
        changes,
      })
    ).toEqual({ version: "0.2.0", distTag: "latest", publish: false });
  });

  it("publishes the next beta for a frontend pre-release", () => {
    expect(
      planRelease({
        version: "0.2.0",
        publishedVersions: ["0.1.0"],
        prerelease: true,
        changes,
      })
    ).toEqual({ version: "0.2.0-beta.0", distTag: "beta", publish: true });
    expect(
      planRelease({
        version: "0.1.0",
        publishedVersions: ["0.1.0-beta.0", "0.1.0-beta.9", "0.1.0-beta.10"],
        prerelease: true,
        changes,
        latestBetaChanges: "- `hac-card`: card.",
      })
    ).toEqual({ version: "0.1.0-beta.11", distTag: "beta", publish: true });
  });

  it("does not publish a beta without new changes", () => {
    expect(
      planRelease({
        version: "0.2.0",
        publishedVersions: ["0.2.0-beta.0"],
        prerelease: true,
        changes,
        latestBetaChanges: changes,
      })
    ).toEqual({ version: "0.2.0-beta.0", distTag: "beta", publish: false });
  });

  it("leaves the npm tag to a newer frontend release when it runs again", () => {
    // Run again after the next frontend beta published 0.3.0-beta.1
    expect(
      planRelease({
        version: "0.3.0",
        publishedVersions: ["0.2.0", "0.3.0-beta.0", "0.3.0-beta.1"],
        publishedSinceRelease: ["0.3.0-beta.1"],
        prerelease: true,
        changes,
        latestBetaChanges: "- `hac-card`: card.",
      })
    ).toMatchObject({ publish: false, supersededBy: "0.3.0-beta.1" });
    // Run again after the next patch release published 0.3.2
    expect(
      planRelease({
        version: "0.3.1",
        publishedVersions: ["0.3.0", "0.3.2"],
        publishedSinceRelease: ["0.3.2"],
        prerelease: false,
        changes,
      })
    ).toMatchObject({ publish: false, supersededBy: "0.3.2" });
    // A beta since then doesn't hold back a stable version
    expect(
      planRelease({
        version: "0.3.0",
        publishedVersions: ["0.3.0-beta.2", "0.4.0-beta.0"],
        publishedSinceRelease: ["0.4.0-beta.0"],
        prerelease: false,
        changes,
      })
    ).toEqual({ version: "0.3.0", distTag: "latest", publish: true });
  });

  it("knows whether a version it published is still the newest", () => {
    const release = {
      version: "0.3.0",
      distTag: "latest",
      publish: false,
    };

    // Runs again on its own, like after a failed Storybook deploy
    expect(
      planRelease({
        version: "0.3.0",
        publishedVersions: ["0.3.0-beta.0", "0.3.0"],
        publishedSinceRelease: ["0.3.0"],
        prerelease: false,
        changes,
      })
    ).toEqual(release);
    // Runs again after the next patch release: Storybook must not go back
    expect(
      planRelease({
        version: "0.3.0",
        publishedVersions: ["0.3.0-beta.0", "0.3.0", "0.3.1", "0.4.0-beta.0"],
        publishedSinceRelease: ["0.3.0", "0.3.1", "0.4.0-beta.0"],
        prerelease: false,
        changes,
      })
    ).toEqual({ ...release, supersededBy: "0.3.1" });
    // The newer of the two releases runs again
    expect(
      planRelease({
        version: "0.3.1",
        publishedVersions: ["0.3.0", "0.3.1"],
        publishedSinceRelease: ["0.3.0", "0.3.1"],
        prerelease: false,
        changes,
      })
    ).toEqual({ ...release, version: "0.3.1" });
  });

  it("does not publish a version older than the newest stable one", () => {
    // A breaking change in rc made 1.2.0 into 2.0.0, and dev still has 1.2.0
    const publishedVersions = [
      "1.1.0",
      "1.2.0-beta.0",
      "2.0.0-beta.0",
      "2.0.0",
    ];

    expect(
      planRelease({
        version: "1.2.0",
        publishedVersions,
        prerelease: false,
        changes,
      })
    ).toEqual({
      version: "1.2.0",
      distTag: "latest",
      publish: false,
      supersededBy: "2.0.0",
    });
    expect(
      planRelease({
        version: "1.2.0",
        publishedVersions,
        prerelease: true,
        changes,
        latestBetaChanges: "- Something else.",
      })
    ).toEqual({
      version: "1.2.0-beta.1",
      distTag: "beta",
      publish: false,
      supersededBy: "2.0.0",
    });
  });

  it("does not publish a beta of a stable version", () => {
    expect(
      planRelease({
        version: "0.2.0",
        publishedVersions: ["0.2.0-beta.0", "0.2.0"],
        prerelease: true,
        changes,
      })
    ).toBeUndefined();
  });
});

it("finds the versions published since a frontend release, oldest first", () => {
  const dist = { tarball: "" };

  expect(
    versionsPublishedSince(
      {
        versions: {
          "0.2.0": { dist },
          "0.3.0-beta.0": { dist },
          "0.2.1": { dist },
        },
        time: {
          created: "2026-01-01T00:00:00.000Z",
          "0.2.0": "2026-11-25T18:00:00.000Z",
          "0.3.0-beta.0": "2026-12-02T18:05:00.000Z",
          "0.2.1": "2026-12-02T18:03:00.000Z",
        },
      },
      "2026-12-02T18:00:00Z"
    )
  ).toEqual(["0.2.1", "0.3.0-beta.0"]);
});

it("names a version as a Netlify deploy alias", () => {
  expect(versionAlias("1.12.0")).toBe("v1-12-0");
});

it("finds the packages whose source changed", () => {
  expect(
    changedPackageSources([
      "packages/components/src/components/input/hac-input.ts",
      "packages/components/stories/input.stories.ts",
      "packages/frontend-sdk/CHANGELOG.md",
      "packages/frontend-sdk/src/index.ts",
      "src/components/ha-card.ts",
    ])
  ).toEqual(["components", "frontend-sdk"]);
});

describe("hasNewUnreleasedChanges", () => {
  const released = releaseChangelog(CHANGELOG, "0.1.0");

  it("accepts an entry added under Unreleased", () => {
    expect(
      hasNewUnreleasedChanges(
        released,
        released.replace("## Unreleased\n", "## Unreleased\n\n- Fix.\n")
      )
    ).toBe(true);
  });

  it("refuses an entry added under a released version", () => {
    expect(
      hasNewUnreleasedChanges(
        released,
        released.replace("## 0.1.0\n", "## 0.1.0\n\n- Fix.\n")
      )
    ).toBe(false);
    expect(hasNewUnreleasedChanges(CHANGELOG, CHANGELOG)).toBe(false);
  });

  it("accepts the changelog of a new package", () => {
    expect(hasNewUnreleasedChanges(undefined, CHANGELOG)).toBe(true);
    expect(hasNewUnreleasedChanges(CHANGELOG, undefined)).toBe(false);
  });
});
