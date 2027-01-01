import type { SupervisorAppEvent } from "../../../../data/supervisor/supervisor";

/**
 * Whether the app dashboard must reload the app after a Supervisor event,
 * so the Configuration tab does not keep the options and schema from
 * before an update.
 */
export const shouldReloadAppOnEvent = (
  appEvent: SupervisorAppEvent,
  slug: string | undefined
): boolean =>
  appEvent.type === "store" ||
  (appEvent.type === "job" && appEvent.done && appEvent.slug === slug);

const appRouteParts = (
  path: string | undefined
): { slug: string | undefined; tab: string } => {
  const [, slug, tab = "info"] = path?.split("/") ?? [];
  return { slug, tab };
};

/**
 * A background refresh must not replace the app while the Configuration
 * tab is open: the config, network and audio editors reset their drafts
 * whenever they receive a new app object, which would silently discard
 * unsaved edits. The refreshed app is applied on leaving the tab instead.
 */
export const shouldDeferAppReload = (path: string | undefined): boolean =>
  appRouteParts(path).tab === "config";

export const shouldApplyDeferredAppReload = (
  oldPath: string | undefined,
  newPath: string | undefined
): boolean => {
  const oldRoute = appRouteParts(oldPath);
  const newRoute = appRouteParts(newPath);
  return (
    oldRoute.tab === "config" &&
    newRoute.tab !== "config" &&
    oldRoute.slug !== undefined &&
    oldRoute.slug === newRoute.slug
  );
};
