import { css } from "lit";

export const editorSectionStyle = css`
  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--ha-space-8);
  }
  .section-title {
    margin: 0 0 var(--ha-space-3);
    color: var(--primary-text-color);
    font-size: var(--ha-font-size-l);
    font-weight: var(--ha-font-weight-medium);
    line-height: var(--ha-line-height-condensed);
  }
`;
