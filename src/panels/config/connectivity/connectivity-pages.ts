import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import type { PageNavigation } from "../../../layouts/hass-tabs-subpage";
import type { PanelInfo, Panels } from "../../../types";
import { configSections } from "../config-sections";

export const CONNECTIVITY_SECTION = "connectivity";

const registeredPanelToPage = (
  panel: PanelInfo,
  badge: string
): PageNavigation => ({
  path: `/${panel.url_path}`,
  name: panel.title || panel.url_path,
  icon: panel.icon || undefined,
  // A registered panel has no translation key, so it supplies its own secondary
  // line as a "description" in its panel config.
  description: panel.config?.description as string | undefined,
  adminOnly: panel.require_admin,
  badge,
});

/**
 * Build the connectivity dashboard list: core rows first in their hardcoded
 * order, then registered panels that opted into the connectivity section,
 * sorted by displayed name (path as tie-breaker). On an exact path collision
 * the core row wins.
 */
export const getConnectivityPages = (
  panels: Panels,
  language: string,
  badge: string
): PageNavigation[] => {
  const corePages = configSections.connectivity;
  const corePaths = new Set(corePages.map((page) => page.path));

  const registeredPages = Object.values(panels)
    .filter((panel) => panel.config_panel_section === CONNECTIVITY_SECTION)
    .map((panel) => registeredPanelToPage(panel, badge))
    .filter((page) => !corePaths.has(page.path))
    .sort(
      (a, b) =>
        caseInsensitiveStringCompare(a.name!, b.name!, language) ||
        caseInsensitiveStringCompare(a.path, b.path, language)
    );

  return [...corePages, ...registeredPages];
};
