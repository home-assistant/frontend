import { css } from "lit";

/**
 * Layout shared by the Apple Home pages, following the backup pages: a
 * narrow column of cards, with rows and lists in `.card-content.list` and
 * text, pickers and forms in `.card-content`.
 */
export const appleHomePageStyles = css`
  .content {
    padding: var(--ha-space-7) var(--ha-content-gutter) 0;
    max-width: var(--ha-content-width-narrow);
    margin: 0 auto;
    gap: var(--ha-space-6);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    margin-bottom: var(--ha-space-18);
  }
  .card-header {
    padding-bottom: var(--ha-space-2);
  }
  .card-header p {
    margin: var(--ha-space-1) 0 0;
    font-size: var(--ha-font-size-m);
    color: var(--secondary-text-color);
  }
  .card-content {
    padding: 0 var(--ha-space-4) var(--ha-space-4);
    margin-top: 0;
  }
  .card-content:first-child {
    padding-top: var(--ha-space-4);
  }
  /* Rows keep their own padding, so hover and focus reach the card edges */
  .card-content.list {
    padding: 0 0 var(--ha-space-2);
  }
  .card-content.list:first-child {
    padding-top: var(--ha-space-2);
  }
  .card-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--ha-space-2);
  }
  .card-actions.split {
    justify-content: space-between;
  }
  ha-list-item-button::part(start),
  ha-list-item-base::part(start),
  ha-list-item-switch::part(start),
  ha-list-item-option::part(start),
  ha-row-item ha-svg-icon[slot="start"] {
    color: var(--ha-color-text-secondary);
  }
  h4.subsection {
    margin: var(--ha-space-4) var(--ha-space-4) 0;
    font-size: var(--ha-font-size-l);
    font-weight: var(--ha-font-weight-medium);
  }
  h4.subsection + p {
    margin: var(--ha-space-1) var(--ha-space-4) var(--ha-space-2);
    color: var(--secondary-text-color);
  }
  ha-tip {
    margin: 0 var(--ha-space-4);
  }
  /* An icon button keeps a row as high as one with text on the end */
  ha-icon-button[slot="end"] {
    margin-block: calc(-1 * var(--ha-space-2));
  }
  ha-card > ha-alert {
    display: block;
    margin: 0 var(--ha-space-4) var(--ha-space-4);
  }
  .secondary {
    color: var(--secondary-text-color);
  }
  /* Top aligned, so nothing moves when the subtitle comes or goes */
  .status {
    display: flex;
    align-items: flex-start;
    gap: var(--ha-space-4);
    padding: var(--ha-space-4);
  }
  .status h2 {
    margin: 0;
    font-size: var(--ha-font-size-xl);
    font-weight: var(--ha-font-weight-normal);
  }
  .status p {
    margin: var(--ha-space-1) 0 0;
  }
  .status .grow {
    flex: 1;
  }
  .status-icon {
    --mdc-icon-size: 40px;
    color: var(--primary-text-color);
  }
  .pairing {
    padding: 0 var(--ha-space-4) var(--ha-space-4);
  }
  .dot {
    display: inline-block;
    width: var(--ha-space-2);
    height: var(--ha-space-2);
    border-radius: var(--ha-border-radius-circle);
    margin-inline-end: var(--ha-space-1);
  }
  .dot.on {
    background-color: var(--success-color);
  }
  .dot.off {
    background-color: var(--error-color);
  }
  .alert-action::part(label) {
    white-space: nowrap;
  }
`;
