export interface NavigationMetrics {
  scale: number;
  width: number;
  height: number;
  icon: number;
  label: number;
  indicator: number;
  action: number;
  paddingInline: number;
  paddingBlock: number;
}

const presets = {
  medium: {
    scale: 1.25,
    width: 68,
    height: 64,
    icon: 32,
    label: 17.5,
    indicator: 3,
    action: 64,
    paddingInline: 16,
    paddingBlock: 8,
  },
  large: {
    scale: 1.5,
    width: 96,
    height: 80,
    icon: 40,
    label: 21,
    indicator: 4,
    action: 80,
    paddingInline: 24,
    paddingBlock: 12,
  },
} satisfies Record<string, NavigationMetrics>;

export type NavigationSize = "small" | keyof typeof presets;

export const navigationMetrics = (
  size?: NavigationSize
): NavigationMetrics | undefined =>
  size && size !== "small" ? presets[size] : undefined;

// Leave room for the menu, secondary actions, two arrows and at least
// one complete tab. The strip can wrap independently of the sidebar.
export const navigationLayout = (
  metrics: NavigationMetrics,
  available: number,
  actionCount: number
) => {
  const { width, action } = metrics;
  const strip = 2 * action + width;
  return {
    compact: available < strip + actionCount * action,
    separate: available < strip + 2 * action,
  };
};
