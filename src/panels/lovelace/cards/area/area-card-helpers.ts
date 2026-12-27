import type { AreaCardConfig } from "../types";

/**
 * Converts the deprecated `navigation_path` and `show_camera` keys to
 * `tap_action` and `display_type`.
 */
export const migrateAreaCardConfig = (
  config: AreaCardConfig
): AreaCardConfig => {
  const { navigation_path, show_camera, ...rest } = config;
  if (navigation_path === undefined && show_camera === undefined) {
    return config;
  }

  const newConfig: AreaCardConfig = { ...rest };

  if (navigation_path && !newConfig.tap_action) {
    newConfig.tap_action = { action: "navigate", navigation_path };
  }

  if (show_camera !== undefined && !newConfig.display_type) {
    newConfig.display_type = show_camera ? "camera" : "picture";
  }

  return newConfig;
};
