import { describe, expect, it } from "vitest";
import type { RepositoryBase } from "../../../src/data/marketplace/repository";
import {
  authorUrl,
  isCommunityOrganization,
  repositoryAuthors,
} from "../../../src/panels/marketplace/tools/authors";

const repository = (authors: string[] | undefined, fullName = "owner/repo") =>
  ({ authors, full_name: fullName }) as RepositoryBase;

describe("repositoryAuthors", () => {
  it("names the authors without their @", () => {
    expect(repositoryAuthors(repository(["@one", "two"]))).toEqual([
      "one",
      "two",
    ]);
  });

  it.each([[], undefined])(
    "names the owner without authors (%s)",
    (authors) => {
      expect(repositoryAuthors(repository(authors))).toEqual(["owner"]);
    }
  );
});

describe("authorUrl", () => {
  it.each([
    [undefined, "owner/repo", "https://github.com/owner"],
    [undefined, "codeberg.org/owner/repo", "https://codeberg.org/owner"],
    // A repository names GitHub accounts, wherever it is
    [["@owner"], "codeberg.org/owner/repo", "https://github.com/owner"],
  ])("finds the owner of %s in %s", (authors, fullName, url) => {
    const item = repository(authors, fullName);
    expect(repositoryAuthors(item)).toEqual(["owner"]);
    expect(authorUrl(item, "owner")).toBe(url);
  });
});

describe("isCommunityOrganization", () => {
  it.each([
    ["custom-cards", true],
    ["owner", false],
  ])("tells %s apart", (author, expected) => {
    expect(isCommunityOrganization(author)).toBe(expected);
  });
});
