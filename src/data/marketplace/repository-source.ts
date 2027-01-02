export interface RepositorySource {
  // Undefined for GitHub
  forge?: string;
  owner: string;
  name: string;
}

/**
 * Return where a repository is, from its full name.
 *
 * A repository on GitHub is owner/name. One on another forge, like Codeberg or
 * a Forgejo or Gitea server, has the host in front: codeberg.org/owner/name.
 */
export const repositorySource = (fullName: string): RepositorySource => {
  const parts = fullName.split("/");
  const [owner, name] = parts.slice(-2);
  return { forge: parts.length > 2 ? parts[0] : undefined, owner, name };
};

export const isForgeRepository = (fullName: string): boolean =>
  repositorySource(fullName).forge !== undefined;

// The address of its page, GitHub and the other forges have the issues below it
export const repositoryWebUrl = (fullName: string): string =>
  isForgeRepository(fullName)
    ? `https://${fullName}`
    : `https://github.com/${fullName}`;
