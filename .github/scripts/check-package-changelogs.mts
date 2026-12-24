// Fails a pull request that changes the source of a package in packages/
// without adding to the "## Unreleased" section of its CHANGELOG.md. Those
// changes decide whether the package is released with the next frontend
// release, and become its release notes (see package-release.mts), so an
// entry under another heading would never be released. The "No changelog"
// label skips the check, for changes people using the package won't notice.
// Invoked from .github/workflows/packages.yaml via actions/github-script:
//
//   const { default: checkPackageChangelogs } =
//     await import(`${process.env.GITHUB_WORKSPACE}/.github/scripts/check-package-changelogs.mts`);
//   await checkPackageChangelogs({ github, context, core });

import type { Octokit } from "@octokit/rest";
import type {
  Context,
  GitHubScriptArgs,
  PullRequestPayload,
} from "./github-script.d.ts";
import { withRetry } from "./github-retry.mts";
import { getUnreleasedChanges } from "./package-release.mts";

export const SKIP_LABEL = "No changelog";

const PACKAGE_SOURCE = /^packages\/([^/]+)\/src\//;

// The packages whose source the changed files touch
export const changedPackageSources = (files: string[]) =>
  [
    ...new Set(files.flatMap((file) => file.match(PACKAGE_SOURCE)?.[1] ?? [])),
  ].sort();

// Whether the head changelog has new or changed entries under Unreleased
export const hasNewUnreleasedChanges = (base?: string, head?: string) => {
  const changes = head ? getUnreleasedChanges(head) : "";

  return changes !== "" && changes !== (base ? getUnreleasedChanges(base) : "");
};

// A file at a commit, or undefined when it doesn't exist there
const readFile = async (
  github: Octokit,
  context: Context<PullRequestPayload>,
  path: string,
  ref: string
) => {
  try {
    const { data } = await withRetry(`${path} lookup at ${ref}`, () =>
      github.rest.repos.getContent({
        ...context.repo,
        path,
        ref,
        mediaType: { format: "raw" },
      })
    );

    // The raw media type returns the file contents as a string, but Octokit
    // types the response as the JSON form
    if (typeof data !== "string") {
      throw new Error(`Expected raw ${path} contents`);
    }

    return data;
  } catch (err) {
    if (err instanceof Error && "status" in err && err.status === 404) {
      return undefined;
    }

    throw err;
  }
};

export default async function checkPackageChangelogs({
  github,
  context,
  core,
}: GitHubScriptArgs<PullRequestPayload>) {
  const pr = context.payload.pull_request;

  const files = await withRetry("changed files list", () =>
    github.paginate(github.rest.pulls.listFiles, {
      ...context.repo,
      pull_number: pr.number,
      per_page: 100,
    })
  );

  // A file moved out of a package's source changes that package too
  const changed = files.flatMap(({ filename, previous_filename }) =>
    previous_filename ? [filename, previous_filename] : [filename]
  );
  const missing: string[] = [];

  for (const name of changedPackageSources(changed)) {
    const path = `packages/${name}/CHANGELOG.md`;
    const [base, head] = changed.includes(path)
      ? // eslint-disable-next-line no-await-in-loop
        await Promise.all([
          readFile(github, context, path, pr.base.sha),
          readFile(github, context, path, pr.head.sha),
        ])
      : [];

    if (!hasNewUnreleasedChanges(base, head)) {
      missing.push(name);
    }
  }

  if (missing.length === 0) {
    core.info("Every changed package has a changelog entry under Unreleased");

    return;
  }

  if (pr.labels.some(({ name }) => name === SKIP_LABEL)) {
    core.info(
      `Skipped for ${missing.join(", ")}: the pull request has the "${SKIP_LABEL}" label`
    );

    return;
  }

  for (const name of missing) {
    core.error(
      `Add an entry under "## Unreleased" for this change, as only those are released, or the "${SKIP_LABEL}" label when people using the package won't notice it`,
      { file: `packages/${name}/CHANGELOG.md` }
    );
  }

  core.setFailed(
    `Changed packages without a changelog entry under Unreleased: ${missing.join(", ")}`
  );
}
