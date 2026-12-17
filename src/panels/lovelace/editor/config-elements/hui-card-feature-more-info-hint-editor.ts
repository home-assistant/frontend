import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import "../../../../components/ha-alert";
import type {
  LovelaceCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";

@customElement("hui-card-feature-more-info-hint-editor")
export class HuiCardFeatureMoreInfoHintEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state() private _config?: LovelaceCardFeatureConfig;

  public setConfig(config: LovelaceCardFeatureConfig): void {
    this._config = config;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const descriptionKey =
      `ui.panel.lovelace.editor.features.types.${this._config.type}.description` satisfies LocalizeKeys;

    return html`
      <ha-alert alert-type="info"> ${this._localize(descriptionKey)} </ha-alert>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-card-feature-more-info-hint-editor": HuiCardFeatureMoreInfoHintEditor;
  }
}
