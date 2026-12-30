import { fireEvent } from "../../common/dom/fire_event";
import { afterNextRender } from "../../common/util/render-status";
import type { MoreInfoDialogParams } from "./ha-more-info-dialog";

export const loadMoreInfoDialog = () => import("./ha-more-info-dialog");

const preloadMoreInfoDialog = () => {
  if (!customElements.get("ha-more-info-dialog")) {
    // A real request still goes through the dialog manager's error handling.
    loadMoreInfoDialog().catch(() => undefined);
  }
};

const preloadWhenIdle = () => {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(preloadMoreInfoDialog, { timeout: 1500 });
  } else {
    preloadMoreInfoDialog();
  }
};

export const scheduleMoreInfoPreload = () => {
  // Cards can still be mounting when the panel signals readiness. Start
  // the grace period on the first frame and let pending updates paint after it.
  requestAnimationFrame(() => {
    setTimeout(() => afterNextRender(preloadWhenIdle), 200);
  });
};

export const showMoreInfoDialog = (
  element: HTMLElement,
  params: MoreInfoDialogParams
) => fireEvent(element, "hass-more-info", params);
