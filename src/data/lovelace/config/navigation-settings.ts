import type { NavigationSize } from "./navigation";

export const navigationSizes = [
  "small",
  "medium",
  "large",
] as const satisfies readonly NavigationSize[];

export interface NavigationSettings {
  size: NavigationSize;
  expand_on_tap: boolean;
  // true limits confirmation to icon-only tabs.
  show_tab_confirmation: boolean | "all";
  confirmation_opacity: number;
  confirmation_scale: number;
}

export type DashboardNavigationConfig = Partial<
  Omit<NavigationSettings, "size">
> & {
  size?: NavigationSize | "default";
};

export const confirmationScaleRange = [0.5, 2] as const;
export const confirmationOpacityRange = [0.1, 1] as const;
const defaultOpacity = 0.85;

const isMapping = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function inRange(
  value: unknown,
  [min, max]: readonly [number, number]
): value is number {
  return typeof value === "number" && value >= min && value <= max;
}

// Resolve fields independently so one typo in a YAML dashboard cannot disable
// a valid setting. The former "default" size uses the same path as "small".
export function resolveNavigationSettings(
  config?: unknown
): NavigationSettings {
  const value = isMapping(config) ? config : {};
  const opacity = value.confirmation_opacity;
  return {
    size: navigationSizes.find((size) => value.size === size) ?? "small",
    expand_on_tap: value.expand_on_tap === true,
    show_tab_confirmation:
      value.show_tab_confirmation === "all"
        ? "all"
        : value.show_tab_confirmation === true,
    // Older dashboards allowed a completely transparent background.
    confirmation_opacity: inRange(opacity, [0, confirmationOpacityRange[1]])
      ? Math.max(confirmationOpacityRange[0], opacity)
      : defaultOpacity,
    confirmation_scale: inRange(
      value.confirmation_scale,
      confirmationScaleRange
    )
      ? value.confirmation_scale
      : 1,
  };
}

// Visual edits only update the exposed settings. A reset must also preserve
// valid YAML-only scale values and any unrelated extension fields.
export function navigationConfigFromForm(
  settings: NavigationSettings,
  original?: DashboardNavigationConfig
): DashboardNavigationConfig | undefined {
  const result: DashboardNavigationConfig & Record<string, unknown> = {
    ...(isMapping(original) ? original : {}),
    ...settings,
  };
  delete result.inherit_preferences;
  if (settings.size === "small") delete result.size;
  if (!settings.expand_on_tap) delete result.expand_on_tap;
  if (!settings.show_tab_confirmation) delete result.show_tab_confirmation;
  if (settings.confirmation_opacity === defaultOpacity) {
    delete result.confirmation_opacity;
  }
  const scale = original?.confirmation_scale;
  if (inRange(scale, confirmationScaleRange)) {
    result.confirmation_scale = scale;
  } else if (settings.confirmation_scale === 1) {
    delete result.confirmation_scale;
  }
  return Object.keys(result).length ? result : undefined;
}
