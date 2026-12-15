import { css } from "lit";

/*
 * Fallback order like hac-card: --hac-field-* first, then the theme variables
 * Home Assistant defines today, then the semantic tokens and their light
 * values for use outside Home Assistant.
 */
export const fieldStyles = css`
  :host {
    --_background: var(
      --hac-field-background,
      var(--ha-color-form-background, #eeebe8)
    );
    --_border-color: var(
      --hac-field-border-color,
      var(--ha-color-border-neutral-quiet, #e6e6e6)
    );
    --_focus-color: var(
      --hac-field-focus-color,
      var(--primary-color, var(--ha-color-border-primary-loud, #009ac7))
    );
    --_error-color: var(
      --hac-field-error-color,
      var(--error-color, var(--ha-color-on-danger-quiet, #dc3146))
    );
    --_secondary-color: var(
      --secondary-text-color,
      var(--ha-color-text-secondary, #5e5e5e)
    );
    --_text-color: var(
      --primary-text-color,
      var(--ha-color-text-primary, #141414)
    );
    --_min-height: var(--hac-field-min-height, 44px);
    /* Gap from the buttons in the box to its outer edge, border included */
    --_button-inset: var(--ha-space-1, 4px);
    --_button-size: calc(var(--_min-height) - 2 * var(--_button-inset));
    display: block;
    color: var(--_text-color);
    font-family: var(--ha-font-family-body, inherit);
    text-align: start;
  }

  :host([hidden]) {
    display: none !important;
  }

  [hidden] {
    display: none !important;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--ha-space-2, 8px);
  }

  .field.disabled {
    opacity: 0.4;
  }

  .label-row,
  .support {
    padding-inline: var(--ha-space-4, 16px);
    color: var(--_secondary-color);
    font-size: var(--ha-font-size-s, 12px);
    font-weight: var(--ha-font-weight-normal, 400);
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .label-row {
    display: flex;
    align-items: center;
    gap: var(--ha-space-1, 4px);
  }

  #label {
    font-weight: var(--ha-font-weight-medium, 500);
  }

  /* Keeps the row at the height of its text */
  .label-row hac-info-button {
    margin-block: -6px;
  }

  .screen-reader-only {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    border: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .box {
    display: flex;
    align-items: center;
    gap: var(--ha-space-2, 8px);
    box-sizing: border-box;
    min-height: var(--_min-height);
    padding-inline: var(--ha-space-4, 16px);
    border: 1px solid var(--_border-color);
    border-radius: var(
      --hac-field-border-radius,
      var(--ha-border-radius-xl, 16px)
    );
    background-color: var(--_background);
    cursor: text;
    transition: border-color 150ms ease-in-out;
  }

  .box.with-end {
    padding-inline-end: calc(var(--_button-inset) - 1px);
  }

  /* Focus and errors keep their color on hover */
  .field:not(.disabled, .readonly, .invalid) .box:hover:not(:focus-within) {
    border-color: var(--_secondary-color);
  }

  /* An outline, unlike a shadow, also shows in forced colors mode */
  .box:focus-within {
    border-color: var(--_focus-color);
    outline: 1px solid var(--_focus-color);
  }

  .field.invalid .box {
    border-color: var(--_error-color);
    outline-color: var(--_error-color);
  }

  .field.disabled .box {
    cursor: default;
  }

  .control {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: inherit;
    font: inherit;
    /* 16px keeps iOS from zooming in on focus */
    font-size: var(--ha-font-size-l, 16px);
    line-height: 20px;
  }

  ::slotted([slot="start"]),
  ::slotted([slot="end"]) {
    flex: none;
  }

  .icon-button {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--_button-size);
    height: var(--_button-size);
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--ha-border-radius-lg, 12px);
    background: none;
    color: var(--_secondary-color);
    cursor: pointer;
  }

  @media (hover: hover) {
    .icon-button:hover {
      background-color: color-mix(in srgb, currentColor 10%, transparent);
      color: var(--_text-color);
    }
  }

  .icon-button:focus-visible {
    outline: 2px solid var(--_focus-color);
    outline-offset: -2px;
  }

  .icon {
    display: block;
    width: 22px;
    height: 22px;
    fill: currentColor;
  }

  .support.error {
    color: var(--_error-color);
  }
`;
