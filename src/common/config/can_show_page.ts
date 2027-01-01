import type { HassConfig } from "home-assistant-js-websocket";
import type { PageNavigation } from "../../layouts/hass-tabs-subpage";
import type { HomeAssistant } from "../../types";
import { ensureArray } from "../array/ensure-array";
import { isComponentLoaded } from "./is_component_loaded";

export const canShowPage = (
  config: HassConfig,
  entities: HomeAssistant["entities"],
  page: PageNavigation
) =>
  (isCore(page) || isLoadedIntegration(config, page)) &&
  (!page.filter || page.filter(entities));

export const isLoadedIntegration = (config: HassConfig, page: PageNavigation) =>
  !page.component ||
  ensureArray(page.component).some((integration) =>
    isComponentLoaded(config, integration)
  );

export const isCore = (page: PageNavigation) => page.core;
