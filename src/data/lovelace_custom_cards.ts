import type { HassEntityState, Connection } from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";
import type { LovelaceCardFeatureContext } from "../panels/lovelace/card-features/types";
import type { LovelaceBadgeConfig } from "./lovelace/config/badge";
import type { LovelaceCardConfig } from "./lovelace/config/card";

export interface CustomCardSuggestion<
  T extends LovelaceCardConfig = LovelaceCardConfig,
> {
  label?: string;
  config: T;
}

export interface CustomBadgeSuggestion<
  T extends LovelaceBadgeConfig = LovelaceBadgeConfig,
> {
  label?: string;
  config: T;
}

export interface CustomCardEntry {
  type: string;
  name?: string;
  description?: string;
  preview?: boolean;
  documentationURL?: string;
  getEntitySuggestion?: (
    hass: HomeAssistant,
    entityId: string
  ) => CustomCardSuggestion | CustomCardSuggestion[] | null;
}

export interface CustomBadgeEntry {
  type: string;
  name?: string;
  description?: string;
  preview?: boolean;
  documentationURL?: string;
  getEntitySuggestion?: (
    hass: HomeAssistant,
    entityId: string
  ) => CustomBadgeSuggestion | CustomBadgeSuggestion[] | null;
}

export interface CustomCardFeatureEntry {
  type: string;
  name?: string;
  /** @deprecated Use `isSupported` */
  supported?: (stateObj: HassEntityState) => boolean;
  isSupported?: (
    hass: HomeAssistant,
    context: LovelaceCardFeatureContext
  ) => boolean;
  configurable?: boolean;
}

export interface CustomCardsWindow {
  customCards?: CustomCardEntry[];
  customCardFeatures?: CustomCardFeatureEntry[];
  customBadges?: CustomBadgeEntry[];
  /**
   * @deprecated Use customCardFeatures
   */
  customTileFeatures?: CustomCardFeatureEntry[];
}

export const CUSTOM_TYPE_PREFIX = "custom:";

const customCardsWindow = window as CustomCardsWindow;

if (!("customCards" in customCardsWindow)) {
  customCardsWindow.customCards = [];
}
if (!("customCardFeatures" in customCardsWindow)) {
  customCardsWindow.customCardFeatures = [];
}
if (!("customBadges" in customCardsWindow)) {
  customCardsWindow.customBadges = [];
}
if (!("customTileFeatures" in customCardsWindow)) {
  customCardsWindow.customTileFeatures = [];
}

export const customCards = customCardsWindow.customCards!;
export const getCustomCardFeatures = () => [
  ...customCardsWindow.customCardFeatures!,
  ...customCardsWindow.customTileFeatures!,
];
export const customBadges = customCardsWindow.customBadges!;

export const getCustomCardEntry = (type: string) =>
  customCards.find((card) => card.type === type);

export const getCustomBadgeEntry = (type: string) =>
  customBadges.find((badge) => badge.type === type);

export const isCustomType = (type: string) =>
  type.startsWith(CUSTOM_TYPE_PREFIX);

export const hasCustomType = (
  configs: readonly ({ type?: string } | undefined)[]
) => configs.some((config) => isCustomType(config?.type ?? ""));

export const stripCustomPrefix = (type: string) =>
  type.slice(CUSTOM_TYPE_PREFIX.length);

export const fetchExtraJsIntegrations = (conn: Connection) =>
  conn.sendMessagePromise<Record<string, string>>({
    type: "frontend/get_extra_js_integrations",
  });

export const getCustomCardIntegration = (
  type: string,
  integrations: Record<string, string>
): string | undefined => {
  const entry = getCustomCardEntry(type);
  if (!entry) {
    return undefined;
  }
  const byPath = new Map(
    Object.entries(integrations).map(([url, domain]) => [
      new URL(url, location.origin).pathname,
      domain,
    ])
  );
  const customCardSources: WeakMap<CustomCardEntry, string[]> =
    (
      window as unknown as {
        __haCustomCardSources?: WeakMap<CustomCardEntry, string[]>;
      }
    ).__haCustomCardSources ?? new WeakMap();
  for (const url of customCardSources.get(entry) ?? []) {
    const domain = byPath.get(new URL(url).pathname);
    if (domain) {
      return domain;
    }
  }
  return undefined;
};
