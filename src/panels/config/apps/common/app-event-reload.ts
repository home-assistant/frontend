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
 * unsaved edits. The refresh is deferred instead and the app is fetched
 * again on leaving the tab, so settings saved in the meantime (audio
 * settings emit no hass-api-called) are not overwritten by a stale
 * snapshot taken before the save.
 */
export const shouldDeferAppReload = (path: string | undefined): boolean =>
  appRouteParts(path).tab === "config";

/**
 * A background load that supersedes a pending foreground reload must not
 * defer instead of applying: the foreground reload (for example after
 * Reset) was meant to update the form, and its response is discarded as
 * superseded, so deferring the background response too would leave the
 * form showing the pre-reset options.
 */
export const shouldDeferBackgroundAppReload = (
  path: string | undefined,
  slug: string,
  pendingForegroundSlug: string | undefined
): boolean => shouldDeferAppReload(path) && pendingForegroundSlug !== slug;

/**
 * A failed background refresh may only be suppressed while the app it
 * requested is the one on screen. When navigating from app A to B, a
 * background load for B can supersede the foreground request; suppressing
 * its failure because A exists would keep showing A under B's URL.
 */
export const shouldSuppressBackgroundAppError = (
  shownSlug: string | undefined,
  requestedSlug: string
): boolean => shownSlug === requestedSlug;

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

/**
 * Only the latest load for the app still on screen may apply its result.
 * Foreground and background loads share one generation counter, so a slow
 * background refresh started before a foreground reload (for example the
 * reload after saving options) cannot overwrite or defer stale data once
 * the newer load has succeeded.
 */
export const isCurrentAppLoad = (
  generation: number,
  currentGeneration: number,
  requestedSlug: string,
  currentSlug: string | undefined
): boolean => generation === currentGeneration && requestedSlug === currentSlug;
