import { mdiCheckDecagram, mdiStar } from "@mdi/js";
import collectionDomains from "../../build/integration_collections.json";

// The domains come from the website, downloaded on every build by
// build-scripts/gulp/gen-integration-collections.js
export const INTEGRATION_COLLECTIONS = {
  featured: { icon: mdiStar, domains: collectionDomains.featured },
  works_with: { icon: mdiCheckDecagram, domains: collectionDomains.works_with },
};

export type IntegrationCollection = keyof typeof INTEGRATION_COLLECTIONS;
