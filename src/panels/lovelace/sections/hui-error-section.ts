import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-svg-icon";
import type { LovelaceSectionElement } from "../../../data/lovelace";
import type { LovelaceSectionConfig } from "../../../data/lovelace/config/section";

export interface ErrorSectionConfig extends LovelaceSectionConfig {
  error: string;
}

export const createErrorSectionElement = (config: ErrorSectionConfig) => {
  const el = document.createElement(
    "hui-error-section"
  ) as LovelaceSectionElement;
  el.setConfig(config);
  return el;
};

export const createErrorSectionConfig = (
  error: string
): ErrorSectionConfig => ({
  type: "error",
  error,
});

@customElement("hui-error-section")
export class HuiErrorSection
  extends LitElement
  implements LovelaceSectionElement
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public isStrategy = false;

  @state() private _config?: ErrorSectionConfig;

  public setConfig(config: ErrorSectionConfig): void {
    this._config = config;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    // Todo improve
    return html`
      <h1>${this._localize("ui.panel.lovelace.editor.error_section.title")}</h1>
      <p>${this._config.error}</p>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-error-section": HuiErrorSection;
  }
}
