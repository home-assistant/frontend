import type { HomeAssistant } from "../types";

export interface AnalyticsPreferences {
  base?: boolean;
  diagnostics?: boolean;
  usage?: boolean;
  statistics?: boolean;
  snapshots?: boolean;
}

export interface Analytics {
  preferences: AnalyticsPreferences;
  onboarded: boolean;
}

export const getAnalyticsDetails = (callWS: HomeAssistant["callWS"]) =>
  callWS<Analytics>({
    type: "analytics",
  });

export const setAnalyticsPreferences = (
  callWS: HomeAssistant["callWS"],
  preferences: AnalyticsPreferences
) =>
  callWS<{ preferences: AnalyticsPreferences }>({
    type: "analytics/preferences",
    preferences,
  });
