import { mdiCheckDecagram, mdiStar } from "@mdi/js";
import collectionDomains from "../../build/integration_collections.json";
import type { LocalizeFunc } from "../common/translations/localize";
import { WORKS_WITH_HOME_ASSISTANT_NAME } from "../common/translations/name-placeholders";

// The domains come from the website, downloaded on every build by
// build-scripts/gulp/gen-integration-collections.js
export const INTEGRATION_COLLECTIONS = {
  featured: { icon: mdiStar, domains: collectionDomains.featured },
  works_with: { icon: mdiCheckDecagram, domains: collectionDomains.wwha },
};

export type IntegrationCollection = keyof typeof INTEGRATION_COLLECTIONS;

// Works with Home Assistant is a program name, so it is not translated
export const integrationCollectionName = (
  collection: IntegrationCollection,
  localize: LocalizeFunc
): string =>
  collection === "works_with"
    ? WORKS_WITH_HOME_ASSISTANT_NAME
    : localize("ui.panel.config.integrations.featured");
