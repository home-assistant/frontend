import integrationCollections from "../../build/integration_collections.json";

export type IntegrationCollection = keyof typeof integrationCollections;

// From the website's integrations page, downloaded on every build
export const INTEGRATION_COLLECTIONS: Record<IntegrationCollection, string[]> =
  integrationCollections;
