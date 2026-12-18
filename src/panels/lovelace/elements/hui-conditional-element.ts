import type { PropertyValues } from "lit";
import { ReactiveElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import {
  hasCustomType,
  isCustomType,
} from "../../../data/lovelace_custom_cards";
import { LegacyHassStatesController } from "../../../state/legacy-hass-states";
import type { HomeAssistant } from "../../../types";
import { ConditionalListenerMixin } from "../../../mixins/conditional-listener-mixin";
import { createStyledHuiElement } from "../cards/picture-elements/create-styled-hui-element";
import { validateConditionalConfig } from "../common/validate-condition";
import type { LovelacePictureElementEditor } from "../types";
import type {
  ConditionalElementConfig,
  LovelaceElement,
  LovelaceElementConfig,
} from "./types";

@customElement("hui-conditional-element")
class HuiConditionalElement
  extends ConditionalListenerMixin<ConditionalElementConfig>(ReactiveElement)
  implements LovelaceElement
{
  public static async getConfigElement(): Promise<LovelacePictureElementEditor> {
    await import("../editor/config-elements/elements/hui-conditional-element-editor");
    return document.createElement("hui-conditional-element-editor");
  }

  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    this.setupConditionalListeners();
    this._updateVisibility();
  }

  @state() protected _config?: ConditionalElementConfig;

  private _elements: LovelaceElement[] = [];

  private _customElements = new WeakSet<LovelaceElement>();

  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this._hass,
    onHass: (hass) => {
      this._elements.forEach((el) => {
        if (el.parentElement && this._customElements.has(el)) {
          el.hass = hass;
        }
      });
    },
  });

  protected createRenderRoot() {
    return this;
  }

  public setConfig(config: ConditionalElementConfig): void {
    if (
      !config.conditions ||
      !Array.isArray(config.conditions) ||
      !config.elements ||
      !Array.isArray(config.elements) ||
      !validateConditionalConfig(config.conditions)
    ) {
      throw new Error("Invalid configuration");
    }

    this._elements.forEach((el) => el.parentElement?.removeChild(el));
    this._elements = [];

    this._customElements = new WeakSet();
    config.elements.forEach((elementConfig: LovelaceElementConfig) => {
      const element = createStyledHuiElement(elementConfig);
      if (isCustomType(elementConfig.type)) {
        this._customElements.add(element);
      }
      this._elements.push(element);
    });
    this._legacyHassStates.setActive(hasCustomType(config.elements));

    this._config = config;
  }

  public connectedCallback() {
    super.connectedCallback();
    this._updateVisibility();
  }

  protected setupConditionalListeners() {
    if (!this._config) {
      return;
    }

    super.setupConditionalListeners(this._config.conditions);
  }

  protected update(changed: PropertyValues): void {
    super.update(changed);

    if (changed.has("_config")) {
      this.setupConditionalListeners();
      this._updateVisibility();
    }
  }

  protected _updateVisibility() {
    const hass = this._hass;
    if (!hass || !this._config) {
      return;
    }

    const visible = this._conditionsVisible();
    const customHass = this._legacyHassStates.apply(hass);

    this._elements.forEach((el) => {
      if (visible) {
        el.hass = this._customElements.has(el) ? customHass : hass;
        if (!el.parentElement) {
          this.appendChild(el);
        }
      } else if (el.parentElement) {
        this.removeChild(el);
      }
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-conditional-element": HuiConditionalElement;
  }
}
