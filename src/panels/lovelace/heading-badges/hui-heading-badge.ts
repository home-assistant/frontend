import type { PropertyValues } from "lit";
import { ReactiveElement } from "lit";
import { customElement, property } from "lit/decorators";
import { fireEvent } from "../../../common/dom/fire_event";
import "../../../components/ha-svg-icon";
import { isCustomType } from "../../../data/lovelace_custom_cards";
import { LegacyHassStatesController } from "../../../state/legacy-hass-states";
import type { HomeAssistant } from "../../../types";
import { ConditionalListenerMixin } from "../../../mixins/conditional-listener-mixin";
import { createHeadingBadgeElement } from "../create-element/create-heading-badge-element";
import type { LovelaceHeadingBadge } from "../types";
import type { LovelaceHeadingBadgeConfig } from "./types";
import { getConfigEntityId } from "../common/get-config-entity-id";

declare global {
  interface HASSDomEvents {
    "heading-badge-visibility-changed": { value: boolean };
    "heading-badge-updated": undefined;
  }
}

@customElement("hui-heading-badge")
export class HuiHeadingBadge extends ConditionalListenerMixin<LovelaceHeadingBadgeConfig>(
  ReactiveElement
) {
  @property({ type: Boolean }) public preview = false;

  @property({ attribute: false }) public config?: LovelaceHeadingBadgeConfig;

  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (!hass) {
      return;
    }
    if (!this._element) {
      if (this.config) {
        this.requestUpdate();
      }
      return;
    }
    try {
      this._element.hass = this._legacyHassStates.apply(hass);
    } catch (_e: any) {
      this._element = undefined;
      this._elementConfig = undefined;
      this._legacyHassStates.setActive(false);
      return;
    }
    this.setupConditionalListeners();
    this._updateVisibility();
  }

  private _elementConfig?: LovelaceHeadingBadgeConfig;

  private _loadingElement = false;

  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this._hass,
    onHass: (hass) => {
      if (this._loadingElement || !this._element) {
        return;
      }
      try {
        this._element.hass = hass;
      } catch (_e: any) {
        this._element = undefined;
        this._elementConfig = undefined;
        this._legacyHassStates.setActive(false);
        return;
      }
      this._updateVisibility();
    },
  });

  public load() {
    if (!this.config) {
      throw new Error("Cannot build heading badge without config");
    }
    this._loadElement(this.config);
  }

  private _element?: LovelaceHeadingBadge;

  protected createRenderRoot() {
    return this;
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
  }

  public connectedCallback() {
    super.connectedCallback();
    this._updateVisibility();
  }

  protected _updateElement(config: LovelaceHeadingBadgeConfig) {
    if (!this._element) {
      return;
    }
    this._element.setConfig(config);
    this._elementConfig = config;
    fireEvent(this, "heading-badge-updated");
  }

  private _loadElement(config: LovelaceHeadingBadgeConfig) {
    this._loadingElement = true;
    try {
      this._element = createHeadingBadgeElement(config);
      this._elementConfig = config;
      this._legacyHassStates.setActive(isCustomType(config.type ?? ""));
      if (this._hass) {
        this._element.hass = this._legacyHassStates.apply(this._hass);
      }
      this._element.addEventListener(
        "ll-upgrade",
        (ev: Event) => {
          ev.stopPropagation();
          if (this._hass) {
            this._element!.hass = this._legacyHassStates.apply(this._hass);
          }
          fireEvent(this, "heading-badge-updated");
        },
        { once: true }
      );
      this._element.addEventListener(
        "ll-rebuild",
        (ev: Event) => {
          ev.stopPropagation();
          this._loadElement(config);
          fireEvent(this, "heading-badge-updated");
        },
        { once: true }
      );
      while (this.lastChild) {
        this.removeChild(this.lastChild);
      }
    } finally {
      this._loadingElement = false;
    }
    this._updateVisibility();
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);

    if (changedProps.has("config")) {
      this._conditionContext = {
        ...this._conditionContext,
        entity_id: this.config ? getConfigEntityId(this.config) : undefined,
      };
    }

    if (!this._element) {
      this.load();
    }
  }

  protected update(changedProps: PropertyValues<this>) {
    super.update(changedProps);

    if (this._element) {
      if (changedProps.has("config")) {
        const elementConfig = this._elementConfig;
        if (this.config !== elementConfig && this.config) {
          const typeChanged = this.config?.type !== elementConfig?.type;
          if (typeChanged) {
            this._loadElement(this.config);
          } else {
            this._updateElement(this.config);
          }
        }
      }
    }

    if (changedProps.has("preview")) {
      this._updateVisibility();
    }
  }

  protected _updateVisibility(conditionsMet?: boolean) {
    if (!this._element || !this._hass) {
      return;
    }

    if (this._element.hidden) {
      this._setElementVisibility(false);
      return;
    }

    if (this.preview) {
      this._setElementVisibility(true);
      return;
    }

    if (this.config?.disabled) {
      this._setElementVisibility(false);
      return;
    }

    const visible = conditionsMet ?? this._conditionsVisible();
    this._setElementVisibility(visible);
  }

  private _setElementVisibility(visible: boolean) {
    if (!this._element) return;

    if (this.hidden !== !visible) {
      this.style.setProperty("display", visible ? "" : "none");
      this.toggleAttribute("hidden", !visible);
      fireEvent(this, "heading-badge-visibility-changed", { value: visible });
    }

    if (!visible && this._element.parentElement) {
      this.removeChild(this._element);
    } else if (visible && !this._element.parentElement) {
      this.appendChild(this._element);
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-heading-badge": HuiHeadingBadge;
  }
}
