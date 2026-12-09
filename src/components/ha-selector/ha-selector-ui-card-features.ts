import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import type { UiCardFeaturesSelector } from "../../data/selector";
import type {
  LovelaceCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../panels/lovelace/card-features/types";
import "../../panels/lovelace/editor/config-elements/hui-card-features-editor";
import type { FeatureType } from "../../panels/lovelace/editor/config-elements/hui-card-features-editor";
import type { EditDetailElementEvent } from "../../panels/lovelace/editor/types";
import type { HomeAssistant } from "../../types";

@customElement("ha-selector-ui_card_features")
export class HaSelectorUiCardFeatures extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false })
  public selector!: UiCardFeaturesSelector;

  @property({ attribute: false }) public value?: LovelaceCardFeatureConfig[];

  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @property() public label?: string;

  protected render() {
    return html`
      ${this.label ? html`<label id="label">${this.label}</label>` : nothing}
      <hui-card-features-editor
        role="group"
        aria-labelledby=${ifDefined(this.label ? "label" : undefined)}
        .hass=${this.hass}
        .context=${this.context}
        .featuresTypes=${
          this.selector.ui_card_features?.types as FeatureType[] | undefined
        }
        .features=${this.value ?? []}
        @features-changed=${this._featuresChanged}
        @edit-detail-element=${this._editFeature}
      ></hui-card-features-editor>
    `;
  }

  private _featuresChanged(
    ev: HASSDomEvent<HASSDomEvents["features-changed"]>
  ) {
    ev.stopPropagation();
    this._setFeatures(ev.detail.features);
  }

  private _editFeature(ev: HASSDomEvent<EditDetailElementEvent>) {
    ev.stopPropagation();
    const index = ev.detail.subElementConfig.index;
    if (index === undefined || !this.value) {
      return;
    }
    fireEvent(this, "edit-sub-element", {
      type: "feature",
      config: this.value[index],
      context: this.context,
      saveConfig: (feature: LovelaceCardFeatureConfig) =>
        this._saveFeature(index, feature),
    });
  }

  private _saveFeature(index: number, feature: LovelaceCardFeatureConfig) {
    const features = [...(this.value ?? [])];
    features[index] = feature;
    this._setFeatures(features);
  }

  private _setFeatures(features: LovelaceCardFeatureConfig[]) {
    fireEvent(this, "value-changed", {
      value: features.length ? features : undefined,
    });
  }

  static styles = css`
    label {
      display: block;
      margin: 0 0 var(--ha-space-2);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-ui_card_features": HaSelectorUiCardFeatures;
  }
}
