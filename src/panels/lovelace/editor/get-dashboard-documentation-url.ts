import { sanitizeHttpUrl } from "../../../common/url/sanitize-http-url";
import {
  getCustomBadgeEntry,
  getCustomCardEntry,
  isCustomType,
  stripCustomPrefix,
} from "../../../data/lovelace_custom_cards";
import { documentationUrlForVersion } from "../../../util/documentation-url";

const NON_STANDARD_CARD_URLS = {
  "energy-date-selection": "energy/#energy-date-picker",
  "energy-compare": "energy/#energy-compare-alert",
  "energy-usage-graph": "energy/#energy-usage-graph",
  "energy-solar-graph": "energy/#solar-production-graph",
  "energy-gas-graph": "energy/#gas-consumption-graph",
  "energy-heat-graph": "energy/#heat-consumption-graph",
  "energy-water-graph": "energy/#water-consumption-graph",
  "energy-distribution": "energy/#energy-distribution",
  "energy-sources-table": "energy/#energy-sources-table",
  "energy-grid-balance": "energy/#grid-energy-balance",
  "energy-grid-neutrality-gauge": "energy/#grid-neutrality-gauge",
  "energy-solar-consumed-gauge": "energy/#solar-consumed-gauge",
  "energy-carbon-consumed-gauge": "energy/#carbon-consumed-gauge",
  "energy-self-sufficiency-gauge": "energy/#self-sufficiency-gauge",
  "energy-devices-graph": "energy/#devices-energy-graph",
  "energy-devices-detail-graph": "energy/#detail-devices-energy-graph",
  "energy-sankey": "energy/#sankey-energy-graph",
  "power-sankey": "energy/#power-flow-sankey-graph",
  "water-sankey": "energy/#water-sankey-graph",
  "water-flow-sankey": "energy/#water-flow-sankey-graph",
  "water-devices-detail-graph": "energy/#water-devices-detail-graph",
  "water-devices-graph": "energy/#water-devices-graph",
  "gas-devices-detail-graph": "energy/#gas-devices-detail-graph",
  "gas-devices-graph": "energy/#gas-devices-graph",
  "gas-sankey": "energy/#gas-sankey-graph",
  "heat-power-sankey": "energy/#heat-power-sankey-graph",
  "gas-flow-sankey": "energy/#gas-flow-sankey-graph",
  "heat-devices-detail-graph": "energy/#heat-devices-detail-graph",
  "heat-devices-graph": "energy/#heat-devices-graph",
  "heat-sankey": "energy/#heat-sankey-graph",
  "power-sources-graph": "energy/#power-sources-graph",
};

const NON_STANDARD_BADGE_URLS = {
  "power-total": "energy/#power-consumption-badge",
  "water-total": "energy/#water-flow-rate-badge",
  "heat-total": "energy/#heat-power-badge",
  "gas-total": "energy/#gas-flow-rate-badge",
};

export const getCardDocumentationURL = (
  version: string,
  type: string
): string | undefined => {
  if (isCustomType(type)) {
    return sanitizeHttpUrl(
      getCustomCardEntry(stripCustomPrefix(type))?.documentationURL
    );
  }

  return `${documentationUrlForVersion(version, "/dashboards/")}${NON_STANDARD_CARD_URLS[type] || type}`;
};

export const getBadgeDocumentationURL = (
  version: string,
  type: string
): string | undefined => {
  if (isCustomType(type)) {
    return sanitizeHttpUrl(
      getCustomBadgeEntry(stripCustomPrefix(type))?.documentationURL
    );
  }

  return `${documentationUrlForVersion(version, "/dashboards/")}${NON_STANDARD_BADGE_URLS[type] || "badges"}`;
};
