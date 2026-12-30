import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { styleMap } from "lit/directives/style-map";
import { computeCssColor } from "../../../common/color/compute-color";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import { fireEvent } from "../../../common/dom/fire_event";
import { stopPropagation } from "../../../common/dom/stop_propagation";
import { computeEntityUnitDisplay } from "../../../common/entity/compute_entity_unit_display";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import { stateActive } from "../../../common/entity/state_active";
import {
  unitPosition,
  valueFromParts,
} from "../../../common/entity/value_parts";
import {
  stateColorBrightness,
  stateColorCss,
} from "../../../common/entity/state_color";
import { isValidEntityId } from "../../../common/entity/valid_entity_id";
import { iconColorCSS } from "../../../common/style/icon_color_css";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-attribute-value";
import "../../../components/ha-card";
import "../../../components/ha-icon";
import { CLIMATE_HVAC_ACTION_TO_MODE } from "../../../data/climate";
import {
  configContext,
  formattersContext,
  uiContext,
} from "../../../data/context";
import { hasCustomType } from "../../../data/lovelace_custom_cards";
import { LegacyHassStatesController } from "../../../state/legacy-hass-states";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type { Themes } from "../../../data/ws-themes";
import type { HomeAssistant, HomeAssistantFormatters } from "../../../types";
import { computeCardSize } from "../common/compute-card-size";
import { actionHandler } from "../common/directives/action-handler-directive";
import { findEntities } from "../common/find-entities";
import { hasAction, hasAnyAction } from "../common/has-action";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import { createHeaderFooterElement } from "../create-element/create-header-footer-element";
import type {
  LovelaceCard,
  LovelaceGridOptions,
  LovelaceHeaderFooter,
} from "../types";
import type { HuiErrorCard } from "./hui-error-card";
import type { EntityCardConfig } from "./types";

@customElement("hui-entity-card")
export class HuiEntityCard extends LitElement implements LovelaceCard {
  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFill: string[]
  ) {
    const includeDomains = ["sensor", "light", "switch"];
    const maxEntities = 1;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFill,
      includeDomains
    );

    return {
      entity: foundEntities[0] || "",
    };
  }

  public static async getConfigForm() {
    return (await import("../editor/config-elements/hui-entity-card-editor"))
      .default;
  }

  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    this._forwardFooterHass();
  }

  @property() public layout?: string;

  @state() private _config?: EntityCardConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes,
  })
  private _themes!: Themes;

  private _footerElement?: HuiErrorCard | LovelaceHeaderFooter;

  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this._hass,
    onHass: (hass) => {
      if (this._footerElement && "hass" in this._footerElement) {
        this._footerElement.hass = hass;
      }
    },
  });

  private _footerHass(hass = this._hass) {
    return hass ? this._legacyHassStates.apply(hass) : hass;
  }

  private _forwardFooterHass() {
    if (this._hass && this._footerElement && "hass" in this._footerElement) {
      this._footerElement.hass = this._footerHass();
    }
  }

  protected _getStateColor(
    stateObj: HassEntityState,
    config: EntityCardConfig
  ) {
    const domain = stateObj ? computeStateDomain(stateObj) : undefined;
    return (
      config &&
      (Boolean(config.color) || (config.state_color ?? domain === "light"))
    );
  }

  public setConfig(config: EntityCardConfig): void {
    if (!config.entity) {
      throw new Error("Entity must be specified");
    }
    if (config.entity && !isValidEntityId(config.entity)) {
      throw new Error("Invalid entity");
    }

    this._config = config;

    this._legacyHassStates.setActive(hasCustomType([this._config.footer]));
    if (this._config.footer) {
      const footerElement = createHeaderFooterElement(this._config.footer);
      // A lazy loaded footer has no `hass` accessor before it is upgraded,
      // so `_forwardFooterHass` skips it until then
      footerElement.addEventListener(
        "ll-upgrade",
        () => {
          if (this._hass && "hass" in footerElement) {
            footerElement.hass = this._footerHass();
          }
        },
        { once: true }
      );
      this._footerElement = footerElement;
      this._forwardFooterHass();
    } else if (this._footerElement) {
      this._footerElement = undefined;
    }
  }

  public async getCardSize(): Promise<number> {
    let size = 2;
    if (this._footerElement) {
      const footerSize = computeCardSize(this._footerElement);
      size += footerSize instanceof Promise ? await footerSize : footerSize;
    }
    return size;
  }

  protected render() {
    if (!this._config || !this._formatters) {
      return nothing;
    }

    const stateObj = this._stateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    const domain = computeStateDomain(stateObj);
    const customUnit = this._config.unit;
    const unit = computeEntityUnitDisplay(
      this._formatters,
      stateObj,
      this._config
    );
    const stateParts = this._formatters.formatEntityStateToParts(stateObj);
    // The unit is styled separately, so place it before or after the value
    // following the locale's native order. A custom unit always trails.
    const unitFirst = !customUnit && unitPosition(stateParts) === "before";

    const name = this._formatters.formatEntityName(stateObj, this._config.name);

    const colored = stateObj && this._getStateColor(stateObj, this._config);
    const color = colored
      ? this._computeColor(stateObj, this._config.color)
      : undefined;

    const fixedFooter =
      this.layout === "grid" && this._footerElement !== undefined;

    return html`
      <ha-card
        tabindex=${ifDefined(
          !this._config.tap_action || hasAction(this._config.tap_action)
            ? "0"
            : undefined
        )}
        class=${classMap({
          "with-fixed-footer": fixedFooter,
          action: hasAnyAction(this._config),
        })}
        style=${styleMap({ "--state-color": color })}
        @action=${this._handleAction}
        .actionHandler=${actionHandler({
          hasHold: hasAction(this._config.hold_action),
          hasDoubleClick: hasAction(this._config.double_tap_action),
        })}
      >
        <div class="header">
          <div class="name" .title=${name}>${name}</div>
          <div class="icon">
            <ha-state-icon
              .icon=${this._config.icon}
              .stateObj=${stateObj}
              data-domain=${ifDefined(domain)}
              data-state=${stateObj.state}
              style=${styleMap({
                color,
                filter: colored ? stateColorBrightness(stateObj) : undefined,
                height: this._config.icon_height
                  ? this._config.icon_height
                  : "",
              })}
            ></ha-state-icon>
          </div>
        </div>
        <div class="info">
          ${
            "attribute" in this._config
              ? this._renderValueWithUnit(
                  stateObj.attributes[this._config.attribute!] !== undefined
                    ? html`<ha-attribute-value
                        hide-unit
                        .stateObj=${stateObj}
                        .attribute=${this._config.attribute!}
                      ></ha-attribute-value>`
                    : this._localize("state.default.unknown"),
                  unit,
                  false
                )
              : this._renderValueWithUnit(
                  valueFromParts(stateParts),
                  unit,
                  unitFirst
                )
          }
        </div>
        <div
          class="footer"
          style=${styleMap({
            "--accent-color":
              this._config.color && color ? "var(--state-color)" : undefined,
          })}
          @touchstart=${stopPropagation}
          @touchcancel=${stopPropagation}
          @touchend=${stopPropagation}
          @keydown=${stopPropagation}
          @click=${stopPropagation}
          @action=${stopPropagation}
        >
          ${this._footerElement}
        </div>
      </ha-card>
    `;
  }

  private _renderValueWithUnit(
    value: TemplateResult | string,
    unit: string,
    unitFirst: boolean
  ) {
    return html`<span
        class=${classMap({ value: true, "first-part": !unitFirst })}
        >${value}</span
      >${
        unit
          ? html`<span
              class=${classMap({ measurement: true, "first-part": unitFirst })}
              >${unit}</span
            >`
          : nothing
      }`;
  }

  protected _computeColor(
    stateObj: HassEntityState,
    color?: string
  ): string | undefined {
    if (color && color !== "state") {
      return stateActive(stateObj) ? computeCssColor(color) : undefined;
    }
    if (stateObj.attributes.hvac_action) {
      const hvacAction = stateObj.attributes.hvac_action;
      if (hvacAction in CLIMATE_HVAC_ACTION_TO_MODE) {
        return stateColorCss(stateObj, CLIMATE_HVAC_ACTION_TO_MODE[hvacAction]);
      }
      return undefined;
    }
    if (stateObj.attributes.rgb_color) {
      return `rgb(${stateObj.attributes.rgb_color.join(",")})`;
    }
    const iconColor = stateColorCss(stateObj);
    if (iconColor) {
      return iconColor;
    }
    return undefined;
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (!this._config || !this._themes) {
      return;
    }

    const oldConfig = changedProps.get("_config") as
      EntityCardConfig | undefined;

    if (
      changedProps.has("_themes") ||
      (changedProps.has("_config") && oldConfig?.theme !== this._config.theme)
    ) {
      applyThemesOnElement(this, this._themes, this._config.theme);
    }
  }

  private _handleAction(ev: ActionHandlerEvent) {
    fireEvent(this, "hass-action", {
      config: this._config!,
      action: ev.detail.action!,
    });
  }

  public getGridOptions(): LovelaceGridOptions {
    return {
      columns: 6,
      rows: 2,
      min_columns: 6,
      min_rows: 2,
    };
  }

  static get styles(): CSSResultGroup {
    return [
      iconColorCSS,
      css`
        ha-card {
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          outline: none;
          transition:
            box-shadow 180ms ease-in-out,
            border-color 180ms ease-in-out;
        }

        ha-card:focus-visible {
          --shadow-default: var(--ha-card-box-shadow, 0 0 0 0 transparent);
          --shadow-focus: 0 0 0 1px var(--state-color, var(--state-icon-color));
          border-color: var(--state-color, var(--state-icon-color));
          box-shadow: var(--shadow-default), var(--shadow-focus);
        }

        ha-card.action {
          cursor: pointer;
        }
        .footer {
          cursor: initial;
        }

        .header {
          display: flex;
          padding: 8px 16px 0;
          justify-content: space-between;
        }

        .name {
          color: var(--secondary-text-color);
          line-height: 40px;
          font-size: var(--ha-font-size-l);
          font-weight: var(--ha-font-weight-medium);
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }

        .icon {
          color: var(--state-icon-color);
          --state-inactive-color: var(--state-icon-color);
          line-height: 40px;
        }

        .info {
          display: flex;
          align-items: baseline;
          padding: 0px 16px 16px;
          margin-top: -4px;
          line-height: var(--ha-line-height-condensed);
        }

        .info > * {
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }

        .value {
          font-size: var(--ha-font-size-3xl);
        }

        .measurement {
          font-size: var(--ha-font-size-l);
          color: var(--secondary-text-color);
        }

        .first-part {
          order: -1; /* ? */
          margin-right: 4px;
          margin-inline-end: 4px;
          margin-inline-start: initial;
        }

        .with-fixed-footer {
          justify-content: flex-start;
        }
        .with-fixed-footer .footer {
          position: absolute;
          right: 0;
          left: 0;
          bottom: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-entity-card": HuiEntityCard;
  }
}
