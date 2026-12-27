import type { RepositoryBase } from "../../../data/marketplace/repository";
import { repositorySource } from "../../../data/marketplace/repository-source";

// These organizations host the work of many people, their name says nothing
// about who made a repository.
const COMMUNITY_ORGANIZATIONS = [
  "custom-cards",
  "custom-components",
  "home-assistant-community-themes",
];

// The authors the repository names, or its owner when it names none
export const repositoryAuthors = (repository: RepositoryBase): string[] => {
  const authors = (repository.authors ?? []).map((author) =>
    author.replace("@", "")
  );
  return authors.length > 0
    ? authors
    : [repositorySource(repository.full_name).owner];
};

// Authors a repository names are GitHub accounts, its owner is an account
// where the repository is
export const authorUrl = (
  repository: RepositoryBase,
  author: string
): string => {
  const { forge } = repositorySource(repository.full_name);
  return forge && !repository.authors?.length
    ? `https://${forge}/${author}`
    : `https://github.com/${author}`;
};

export const isCommunityOrganization = (author: string): boolean =>
  COMMUNITY_ORGANIZATIONS.includes(author);
