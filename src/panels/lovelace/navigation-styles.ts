import { css } from "lit";
import type { NavigationMetrics } from "../../data/lovelace/config/navigation";

export const navigationVariables = (
  metrics: NavigationMetrics,
  measured?: number
) => ({
  "--nav-width": `${metrics.width}px`,
  "--nav-height": `${metrics.height}px`,
  "--nav-icon": `${metrics.icon}px`,
  "--nav-label": `${metrics.label}px`,
  "--nav-indicator": `${metrics.indicator}px`,
  "--nav-action": `${metrics.action}px`,
  "--nav-inline": `${metrics.paddingInline}px`,
  "--nav-block": `${metrics.paddingBlock}px`,
  "--nav-spacing": `${8 * metrics.scale}px`,
  "--nav-measured": measured ? `${measured}px` : undefined,
});

export const navigationStyles = css`
  .scaled {
    --nav-row: max(var(--nav-height), var(--header-height, 56px));
    --nav-rows: 1;
  }
  .scaled.edit-mode,
  .scaled.separate-tabs {
    --nav-rows: 2;
  }
  .scaled hui-view-container {
    padding-top: calc(
      var(
          --nav-measured,
          var(--nav-rows) * var(--nav-row) + var(--safe-area-inset-top, 0px)
        ) +
        var(--view-container-padding-top, 0px)
    );
  }
  .scaled .toolbar {
    min-height: var(--nav-row);
    height: auto;
    position: relative;
    border: 0;
  }
  .scaled:not(.edit-mode) .toolbar::after {
    content: "";
    position: absolute;
    inset: auto 0 0;
    border-bottom: var(--app-header-border-bottom, none);
    pointer-events: none;
  }
  .scaled.separate-tabs .toolbar {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .scaled.separate-tabs ha-tab-group {
    order: 1;
  }
  .scaled .action-items,
  .scaled .tab-bar {
    align-items: center;
    gap: var(--nav-gap, var(--ha-space-1));
  }
  .scaled .action-items {
    margin-inline-start: auto;
  }
  .scaled
    .header
    :is(ha-menu-button, ha-icon-button, ha-icon-button-arrow-prev) {
    --ha-icon-button-size: var(--nav-action);
    --mdc-icon-size: var(--nav-icon);
    flex-shrink: 0;
    line-height: 0;
  }
  .scaled .exit-edit-mode {
    --ha-button-height: var(--nav-action);
  }
  .scaled .exit-edit-mode::part(base) {
    min-width: var(--nav-action);
    font-size: var(--nav-label);
  }
  .scaled.edit-mode .main-title {
    display: flex;
    align-items: center;
    min-width: var(--nav-action);
    margin-inline-start: 0;
  }
  .scaled.edit-mode .main-title span {
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .scaled.edit-mode .toolbar {
    overflow-x: auto;
  }
  .scaled .header .edit-icon {
    padding: 0;
  }
  .scaled .header ha-tab-group {
    --track-width: var(--nav-indicator);
    --nav-gutter: 0px;
    flex: 1 1 0;
    height: auto;
    container-type: inline-size;
    align-self: center;
  }
  .scaled.separate-tabs .header ha-tab-group {
    flex-basis: 100%;
  }
  .scaled .header ha-tab-group.gutters {
    --nav-gutter: var(--nav-action);
  }
  .scaled ha-tab-group::part(nav) {
    padding-inline: var(--nav-gutter);
  }
  .scaled ha-tab-group::part(tabs) {
    gap: var(--nav-gap, var(--ha-space-1));
    border: none;
    align-items: stretch;
  }
  .scaled .header ha-tab-group::part(scroll-button) {
    width: var(--nav-action);
    inset-block: 0;
    background: transparent;
    font-size: var(--nav-icon);
  }
  .scaled .header ha-tab-group::part(scroll-button__button) {
    box-sizing: border-box;
    width: var(--nav-action);
    height: var(--nav-action);
    font-size: var(--nav-icon);
    padding: 0;
    outline-offset: -5px;
  }
  .scaled .header ha-tab-group-tab {
    flex: none;
    box-sizing: border-box;
    height: auto;
    min-block-size: max(var(--nav-row), var(--tab-bar-height, 0px));
    min-inline-size: var(--nav-width);
    max-inline-size: max(var(--nav-width), 100cqi - 2 * var(--nav-gutter));
    font-size: var(--nav-label);
    line-height: 1.2;
    margin-block-end: 0;
    text-align: center;
  }
  .scaled .header ha-tab-group-tab::part(base) {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0;
    height: 100%;
    width: 100%;
    padding-block: var(--nav-block);
    padding-inline-start: max(
      var(--nav-inline),
      var(--ha-tab-padding-start, 0px)
    );
    padding-inline-end: max(var(--nav-inline), var(--ha-tab-padding-end, 0px));
    white-space: normal;
    overflow-wrap: anywhere;
  }
  /* The active border belongs to the host. Keep its contents centered
     relative to the entire target, including that edge. */
  .scaled .header ha-tab-group-tab[active]::part(base) {
    height: calc(100% + var(--nav-indicator));
    margin-block-end: calc(-1 * var(--nav-indicator));
  }
  .scaled .header ha-tab-group-tab:focus-visible::part(base) {
    outline: 3px solid currentColor;
    outline-offset: -6px;
  }
  .scaled .header ha-tab-group-tab ha-icon {
    --mdc-icon-size: var(--nav-icon);
    display: inline-flex;
    flex: none;
    line-height: 0;
  }
  .scaled ha-tab-group-tab.icon-and-title ha-icon {
    margin-inline-end: var(--nav-spacing);
  }
  .scaled.edit-mode .header ha-tab-group-tab[aria-selected="true"]::part(base) {
    padding: 0;
    margin-top: 0;
    flex-wrap: wrap;
  }
  .scaled .header .edit-icon.handle {
    --mdc-icon-size: var(--nav-icon);
    flex: none;
    padding: calc((var(--nav-action) - var(--nav-icon)) / 2);
    box-sizing: content-box;
  }

  /* The controller writes one local scalar each frame. The same real tab
     boxes paint and receive touches. Keep the view's offset independent. */
  .header[data-origin] {
    --p: var(--nav-progress, 1);
    --nav-row: max(var(--nav-height), var(--header-height, 56px));
    --nav-width: calc(56px + 40px * var(--p));
    --nav-height: calc(56px + 24px * var(--p));
    --nav-icon: calc(24px + 16px * var(--p));
    --nav-label: max(var(--ha-font-size-m, 14px), calc(14px + 7px * var(--p)));
    --nav-indicator: calc(2px + 2px * var(--p));
    --nav-action: calc(48px + 32px * var(--p));
    --nav-inline: calc(16px + 8px * var(--p));
    --nav-block: calc(8px + 4px * var(--p));
    --nav-spacing: calc(8px + 4px * var(--p));
    --nav-gap: calc(var(--ha-space-1) * var(--p));
  }
  .header[data-origin="medium"] {
    --nav-width: calc(68px + 28px * var(--p));
    --nav-height: calc(64px + 16px * var(--p));
    --nav-icon: calc(32px + 8px * var(--p));
    --nav-label: max(
      var(--ha-font-size-m, 14px),
      calc(17.5px + 3.5px * var(--p))
    );
    --nav-indicator: calc(3px + var(--p) * 1px);
    --nav-action: var(--nav-height);
    --nav-spacing: calc(10px + 2px * var(--p));
    --nav-gap: var(--ha-space-1);
  }
  /* Keep enough scroll travel while the tabs are still smaller than the
     strip. Otherwise the browser clamps scrollLeft mid-transition. */
  .scaled .header[data-origin] ha-tab-group.gutters::part(tabs) {
    padding-inline-end: calc((1 - var(--p)) * 100cqi);
  }
  .scaled .header[data-origin] ha-tab-group.gutters {
    --nav-gutter: calc(
      var(--start-gutter) + (80px - var(--start-gutter)) * var(--p)
    );
  }
  .scaled .header[data-origin] ha-tab-group::part(scroll-button) {
    background: var(--app-header-background-color);
  }
  .scaled .header[data-origin] ha-tab-group::part(scroll-button__button) {
    width: min(var(--nav-action), var(--nav-gutter));
    overflow: hidden;
  }
  .scaled .header[data-origin] ha-tab-group::part(scroll-button) {
    width: min(var(--nav-action), var(--nav-gutter));
    overflow: hidden;
  }
  /* Fold the second row back between the menu and actions. Keep the
     strip visible and its scroll range continuous while the rows merge. */
  .scaled.separate-tabs .header[data-split] ha-tab-group {
    margin-block-start: calc((var(--p) - 1) * var(--nav-action));
    margin-inline: calc((1 - var(--p)) * var(--nav-action));
  }
  .scaled.separate-tabs .header[data-split] :is(ha-menu-button, .action-items) {
    position: relative;
    z-index: 1;
    background: var(--app-header-background-color);
  }

  .confirmation-area {
    position: fixed;
    z-index: 3;
    top: var(--confirmation-top);
    bottom: var(--safe-area-inset-bottom, 0px);
    width: var(--ha-top-app-bar-width, 100%);
    pointer-events: none;
  }
  .tab-confirmation {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    --bubble-scale: var(--confirmation-scale, 1);
    max-width: min(80%, calc(32rem * var(--bubble-scale)));
    width: max-content;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    gap: calc(var(--ha-space-4) * var(--bubble-scale));
    /* The neutral surface and white content stay the same in both themes. */
    --confirmation-surface: color-mix(
      in srgb,
      var(--dark-grey-color) 80%,
      var(--black-color)
    );
    --confirmation-shadow: 0 1px 0
      color-mix(
        in srgb,
        color-mix(in srgb, var(--dark-grey-color) 65%, var(--black-color))
          var(--confirmation-shadow-opacity),
        transparent
      );
    background: var(--dark-grey-color);
    background: color-mix(
      in srgb,
      var(--confirmation-surface) var(--confirmation-opacity, 85%),
      transparent
    );
    color: var(--white-color);
    padding: calc(var(--ha-space-4) * var(--bubble-scale))
      min(8vw, calc(var(--ha-space-6) * var(--bubble-scale)));
    font-size: min(
      12vw,
      calc(clamp(1.5rem, 2.5vw, 2.125rem) * var(--bubble-scale))
    );
    font-weight: var(--ha-font-weight-medium);
    line-height: 1.2;
    text-align: center;
    overflow-wrap: anywhere;
    border-radius: calc(var(--ha-border-radius-xl, 20px) * var(--bubble-scale));
    max-height: 100%;
    overflow: hidden;
    animation:
      confirm-in 100ms ease-out,
      confirm-out 180ms ease-in calc(var(--confirmation-duration) + 100ms)
        forwards;
  }
  /* The interactive miniature keeps full tab sizes. Smaller arrow
     gutters leave more of the neighbouring tab within reach. */
  .scaled.strip .header ha-tab-group.gutters {
    --nav-gutter: 44px;
  }
  .scaled.strip .header ha-tab-group::part(scroll-button),
  .scaled.strip .header ha-tab-group::part(scroll-button__button) {
    width: 44px;
    font-size: var(--ha-font-size-2xl, 24px);
  }
  .tab-confirmation[data-held] {
    animation: none;
  }
  .tab-confirmation bdi {
    min-width: 0;
    text-shadow: var(--confirmation-shadow);
  }
  .strip .tab-confirmation {
    --bubble-scale: 0.72;
    padding: var(--ha-space-2) var(--ha-space-3);
    font-size: var(--ha-font-size-l);
  }
  .tab-confirmation ha-icon {
    filter: drop-shadow(var(--confirmation-shadow));
    flex: none;
    display: inline-flex;
    --mdc-icon-size: 1.25em;
  }
  @keyframes confirm-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  @keyframes confirm-out {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .tab-confirmation {
      animation: none;
    }
  }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    .tab-confirmation {
      background: var(--black-color);
    }
  }
  @media (forced-colors: active) {
    .tab-confirmation bdi {
      text-shadow: none;
    }
    .tab-confirmation ha-icon {
      filter: none;
    }
    .tab-confirmation {
      background: Canvas;
      color: CanvasText;
      border: 2px solid CanvasText;
    }
  }
`;
