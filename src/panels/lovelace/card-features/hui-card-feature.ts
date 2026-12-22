import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import { isCustomType } from "../../../data/lovelace_custom_cards";
import { LegacyHassStatesController } from "../../../state/legacy-hass-states";
import type { HomeAssistant } from "../../../types";
import type { HuiErrorCard } from "../cards/hui-error-card";
import { createCardFeatureElement } from "../create-element/create-card-feature-element";
import type { LovelaceCardFeature } from "../types";
import type {
  LovelaceCardFeatureConfig,
  LovelaceCardFeatureContext,
  LovelaceCardFeaturePosition,
} from "./types";

@customElement("hui-card-feature")
export class HuiCardFeature extends LitElement {
  private _hass!: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    const oldHass = this._hass;
    this._hass = hass;
    if (!hass || !this._element || !this.feature) {
      return;
    }
    if (!oldHass) {
      this.requestUpdate();
      return;
    }
    this._applyHass(this.feature, hass);
  }

  @property({ attribute: false }) public context!: LovelaceCardFeatureContext;

  @property({ attribute: false }) public feature?: LovelaceCardFeatureConfig;

  @property({ attribute: false }) public color?: string;

  @property({ attribute: false })
  public position?: LovelaceCardFeaturePosition;

  private _element?: LovelaceCardFeature | HuiErrorCard;

  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this._hass,
    onHass: (hass) => this._setCustomFeatureHass(hass),
  });

  private _getFeatureElement(feature: LovelaceCardFeatureConfig) {
    if (!this._element) {
      this._element = createCardFeatureElement(feature);
    }
    return this._element;
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("feature")) {
      this._legacyHassStates.setActive(isCustomType(this.feature?.type ?? ""));
    }
  }

  // Custom features still expect `stateObj` and a new `hass` on state changes.
  private _setCustomFeatureHass(hass: HomeAssistant) {
    const element = this._element as LovelaceCardFeature | undefined;
    if (!element) {
      return;
    }
    element.hass = hass;
    const stateObj = this.context?.entity_id
      ? hass.states[this.context.entity_id]
      : undefined;
    if (stateObj) {
      element.stateObj = stateObj;
    }
  }

  private _applyHass(feature: LovelaceCardFeatureConfig, hass: HomeAssistant) {
    if (isCustomType(feature.type)) {
      this._setCustomFeatureHass(this._legacyHassStates.apply(hass));
    } else {
      (this._element as LovelaceCardFeature).hass = hass;
    }
  }

  protected render() {
    if (!this.feature) {
      return nothing;
    }

    const element = this._getFeatureElement(
      this.feature
    ) as LovelaceCardFeature;

    if (this._hass) {
      element.context = this.context;
      element.color = this.color;
      element.position = this.position;
      this._applyHass(this.feature, this._hass);
    }
    return html`${element}`;
  }

  static styles = css`
    :host > * {
      pointer-events: auto;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-card-feature": HuiCardFeature;
  }
}
