import type { PropertyValues } from "lit";
import { ReactiveElement } from "lit";
import { customElement, property } from "lit/decorators";
import { fireEvent } from "../../../common/dom/fire_event";
import "../../../components/ha-svg-icon";
import "../../../components/skeleton/ha-skeleton-overlay";
import { skeletonKey } from "../../../components/skeleton/skeleton-sizes";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import { isCustomType } from "../../../data/lovelace_custom_cards";
import { LegacyHassStatesController } from "../../../state/legacy-hass-states";
import type { HomeAssistant } from "../../../types";
import { ConditionalListenerMixin } from "../../../mixins/conditional-listener-mixin";
import { migrateLayoutToGridOptions } from "../common/compute-card-grid-size";
import { computeCardSize } from "../common/compute-card-size";
import { getConfigEntityId } from "../common/get-config-entity-id";
import {
  estimatedCardHeight,
  tryCreateCardElement,
} from "../create-element/create-card-element";
import { LovelaceConfigError } from "../common/lovelace-config-error";
import {
  createErrorCardElement,
  lovelaceElementPending,
} from "../create-element/create-element-base";
import type { LovelaceCard, LovelaceGridOptions } from "../types";
import type { ErrorCardConfig } from "./types";

declare global {
  interface HASSDomEvents {
    "card-visibility-changed": { value: boolean };
    "card-updated": undefined;
  }
}

@customElement("hui-card")
export class HuiCard extends ConditionalListenerMixin<LovelaceCardConfig>(
  ReactiveElement
) {
  @property({ type: Boolean }) public preview = false;

  @property({ attribute: false }) public config?: LovelaceCardConfig;

  @property({ attribute: false }) public layout?: string;

  private _hass?: HomeAssistant;

  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (!this._element || !hass) {
      return;
    }
    try {
      this._element.hass = this._legacyHassStates.apply(hass);
    } catch (e: any) {
      // eslint-disable-next-line no-console
      console.error(this.config?.type, e);
      this._loadElement({ type: "error" });
    }
    this._syncConditionContext();
    this.setupConditionalListeners();
    this._updateVisibility();
  }

  private _elementConfig?: LovelaceCardConfig;

  private _loadingElement = false;

  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this._hass,
    onHass: (hass) => {
      if (this._loadingElement || !this._element) {
        return;
      }
      try {
        this._element.hass = hass;
      } catch (e: any) {
        // eslint-disable-next-line no-console
        console.error(this.config?.type, e);
        this._loadElement({ type: "error" });
        return;
      }
      this._updateVisibility();
    },
  });

  public load() {
    if (!this.config) {
      throw new Error("Cannot build card without config");
    }
    this._loadElement(this.config);
  }

  private _element?: LovelaceCard;

  /* Holds the card, and draws its skeleton while its code loads */
  private _overlay = document.createElement("ha-skeleton-overlay");

  constructor() {
    super();
    this._overlay.style.height = "100%";
    this._overlay.style.borderRadius =
      "var(--ha-card-border-radius, var(--ha-border-radius-lg))";
  }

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

  public getCardSize(): number | Promise<number> {
    if (this._element) {
      const size = computeCardSize(this._element);
      return size;
    }
    return 1;
  }

  public getGridOptions(): LovelaceGridOptions {
    const elementOptions = this.getElementGridOptions();
    const configOptions = this.getConfigGridOptions();
    const mergedConfig = {
      ...elementOptions,
      ...configOptions,
    };
    return mergedConfig;
  }

  // options provided by the element
  public getElementGridOptions(): LovelaceGridOptions {
    if (!this._element) return {};

    if (this._element.getGridOptions) {
      const options = this._element.getGridOptions();
      // Some custom cards might return undefined, so we ensure we return an object
      return options || {};
    }
    if (this._element.getLayoutOptions) {
      const options = migrateLayoutToGridOptions(
        this._element.getLayoutOptions()
      );
      return options;
    }
    return {};
  }

  // options provided by the config
  public getConfigGridOptions(): LovelaceGridOptions {
    if (this.config?.grid_options) {
      return this.config.grid_options;
    }
    if (this.config?.layout_options) {
      return migrateLayoutToGridOptions(this.config.layout_options);
    }
    return {};
  }

  protected _updateElement(config: LovelaceCardConfig) {
    if (!this._element) {
      return;
    }
    this._element.setConfig(config);
    this._elementConfig = config;
    this._setSkeletonKeys(config);
    fireEvent(this, "card-updated");
  }

  /* Where the overlay remembers the card's size, which previews don't */
  private _setSkeletonKeys(config: LovelaceCardConfig) {
    this._overlay.skeletonKey = this.preview
      ? undefined
      : skeletonKey(JSON.stringify(config));
    this._overlay.skeletonTypeKey =
      this.preview || !config.type ? undefined : `type:${config.type}`;
  }

  private _loadElement(config: LovelaceCardConfig) {
    this._loadingElement = true;
    try {
      try {
        this._element = tryCreateCardElement(config);
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : undefined;
        const errorConfig: ErrorCardConfig = {
          type: "error",
          message: errorMessage,
        };
        if (err instanceof LovelaceConfigError) {
          errorConfig.message_translation_key = err.translationKey;
        }
        this._element = createErrorCardElement(errorConfig);
      }
      this._elementConfig = config;
      this._legacyHassStates.setActive(isCustomType(config.type ?? ""));
      if (this.hass) {
        this._element.hass = this._legacyHassStates.apply(this.hass);
      }
      this._element.layout = this.layout;
      this._element.preview = this.preview;
      // For backwards compatibility
      (this._element as any).editMode = this.preview;
      // Update element when the visibility of the card changes (e.g. conditional card or filter card)
      this._element.addEventListener("card-visibility-changed", (ev: Event) => {
        ev.stopPropagation();
        this._updateVisibility();
      });
      this._element.addEventListener(
        "ll-upgrade",
        (ev: Event) => {
          ev.stopPropagation();
          if (this.hass) {
            this._element!.hass = this._legacyHassStates.apply(this.hass);
          }
          fireEvent(this, "card-updated");
        },
        { once: true }
      );
      this._element.addEventListener(
        "ll-rebuild",
        (ev: Event) => {
          ev.stopPropagation();
          this._loadElement(config);
          fireEvent(this, "card-updated");
        },
        { once: true }
      );
      while (this.lastChild) {
        this.removeChild(this.lastChild);
      }

      // Initialize visibility conditions before attaching the child so a hidden
      // card is never appended while detached and then removed on connect.
      this._syncConditionContext();
      this.setupConditionalListeners();

      this._overlay.replaceChildren();
      this._setSkeletonKeys(config);
      this.appendChild(this._overlay);

      // A card whose code is still loading has nothing to show yet, so its
      // wave holds the height it had last time, the height of the last card of
      // its type, or a typical height for its type, and at least a row
      const element = this._element;
      const pending = lovelaceElementPending(element);
      this._overlay.loading = pending !== undefined;
      this._overlay.estimating = pending !== undefined;
      this._overlay.estimatedHeight = pending
        ? estimatedCardHeight(config.type)
        : undefined;
      this._overlay.style.minHeight = pending
        ? "var(--row-height, var(--ha-section-grid-row-height, 56px))"
        : "";

      pending?.then(() => {
        if (this._element === element) {
          this._overlay.loading = false;
          this._overlay.estimating = false;
          this._overlay.estimatedHeight = undefined;
          this._overlay.style.minHeight = "";
        }
      });
    } finally {
      this._loadingElement = false;
    }

    this._updateVisibility();
  }

  private _syncConditionContext() {
    const entityId = this.config ? getConfigEntityId(this.config) : undefined;
    if (this._conditionContext.entity_id !== entityId) {
      this._conditionContext = {
        ...this._conditionContext,
        entity_id: entityId,
      };
    }
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);

    if (changedProps.has("config")) {
      this._syncConditionContext();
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
          const typeChanged =
            this.config?.type !== elementConfig?.type || this.preview;
          // Rebuild the card if the type of the card has changed or if we are in preview mode
          if (typeChanged || this.preview) {
            this._loadElement(this.config);
          } else {
            this._updateElement(this.config);
          }
        }
      }
      if (changedProps.has("preview")) {
        // Sizes are remembered outside edit mode only, which this changes
        if (this.config) {
          this._setSkeletonKeys(this.config);
        }

        try {
          this._element.preview = this.preview;
          // For backwards compatibility
          (this._element as any).editMode = this.preview;
          if (this.hasUpdated) {
            fireEvent(this, "card-updated");
          }
        } catch (e: any) {
          // eslint-disable-next-line no-console
          console.error(this.config?.type, e);
          this._loadElement({ type: "error" });
        }
      }
      if (changedProps.has("layout")) {
        try {
          this._element.layout = this.layout;
          // For backwards compatibility
          (this._element as any).isPanel = this.layout === "panel";
        } catch (e: any) {
          // eslint-disable-next-line no-console
          console.error(this.config?.type, e);
          this._loadElement({ type: "error" });
        }
      }
    }

    if (changedProps.has("preview")) {
      this._updateVisibility();
    }
  }

  protected _updateVisibility(conditionsMet?: boolean) {
    if (!this._element || !this.hass) {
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

    const shown = visible && this.hidden;

    if (this.hidden !== !visible) {
      this.style.setProperty("display", visible ? "" : "none");
      this.toggleAttribute("hidden", !visible);
      fireEvent(this, "card-visibility-changed", { value: visible });
    }

    if (this._element.connectedWhileHidden === true) {
      if (!this._element.parentElement) {
        this._overlay.appendChild(this._element);
      } else if (shown) {
        // It had no size while hidden, so its size is remembered now
        this._overlay.refresh();
      }
    } else if (!visible && this._element.parentElement) {
      this._overlay.removeChild(this._element);
    } else if (visible && !this._element.parentElement) {
      this._overlay.appendChild(this._element);
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-card": HuiCard;
  }
}
