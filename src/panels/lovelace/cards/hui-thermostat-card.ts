import { ResizeController } from "@lit-labs/observers/resize-controller";
import { mdiDotsVertical } from "@mdi/js";
import type { PropertyDeclaration, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import { stateColorCss } from "../../../common/entity/state_color";
import "../../../components/ha-card";
import "../../../components/ha-icon-button";
import { isCustomType } from "../../../data/lovelace_custom_cards";
import "../../../state-control/climate/ha-state-control-climate-temperature";
import "../../../state-control/water_heater/ha-state-control-water_heater-temperature";
import type { HomeAssistant } from "../../../types";
import "../card-features/hui-card-features";
import type { HuiCardFeatures } from "../card-features/hui-card-features";
import type { LovelaceCardFeatureContext } from "../card-features/types";
import { findEntities } from "../common/find-entities";
import { hasConfigOrEntityChanged } from "../common/has-changed";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type {
  LovelaceCard,
  LovelaceCardEditor,
  LovelaceGridOptions,
} from "../types";
import type { ThermostatCardConfig } from "./types";

@customElement("hui-thermostat-card")
export class HuiThermostatCard extends LitElement implements LovelaceCard {
  @query(".container") private _container?: HTMLElement;

  // Observe .container, not the host: in a sections view the host keeps its
  // size when the entity appears and the warning is replaced by the control.
  private _resizeController = new ResizeController(this, {
    target: null,
    callback: () => this._container?.clientHeight,
  });

  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-thermostat-card-editor");
    return document.createElement("hui-thermostat-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): ThermostatCardConfig {
    const includeDomains = ["climate"];
    const maxEntities = 1;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFallback,
      includeDomains
    );

    return { type: "thermostat", entity: foundEntities[0] || "" };
  }

  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: ThermostatCardConfig;

  @state() private _featureContext: LovelaceCardFeatureContext = {};

  @query("hui-card-features") private _cardFeatures?: HuiCardFeatures;

  private _hasCustomFeatures = false;

  private _forceUpdate = false;

  public override requestUpdate(
    name?: PropertyKey,
    oldValue?: unknown,
    options?: PropertyDeclaration
  ): void {
    if (name === undefined) {
      this._forceUpdate = true;
    }
    super.requestUpdate(name, oldValue, options);
  }

  public getCardSize(): number {
    return 7;
  }

  public setConfig(config: ThermostatCardConfig): void {
    if (
      !config.entity ||
      !["climate", "water_heater"].includes(config.entity.split(".")[0])
    ) {
      throw new Error(
        "Specify an entity from within the climate or water_heater domain"
      );
    }

    this._config = config;
    this._featureContext = {
      entity_id: config.entity,
    };
    this._hasCustomFeatures = Boolean(
      config.features?.some((feature) => isCustomType(feature.type))
    );
  }

  protected shouldUpdate(changedProps: PropertyValues<this>): boolean {
    if (this._forceUpdate) {
      this._forceUpdate = false;
      return true;
    }
    if (changedProps.size !== 1 || !changedProps.has("hass")) {
      return true;
    }
    const oldHass = changedProps.get("hass") as HomeAssistant | undefined;
    if (!oldHass || !this.hass) {
      return true;
    }
    if (!this._config) {
      return false;
    }
    if (hasConfigOrEntityChanged(this, changedProps)) {
      return true;
    }
    if (this._hasCustomFeatures && this._cardFeatures) {
      this._cardFeatures.hass = this.hass;
    }
    return false;
  }

  private _handleMoreInfo() {
    fireEvent(this, "hass-more-info", {
      entityId: this._config!.entity,
    });
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);

    if (
      !this._config ||
      !this.hass ||
      (!changedProps.has("hass") && !changedProps.has("_config"))
    ) {
      return;
    }

    const oldHass = changedProps.get("hass") as HomeAssistant | undefined;
    const oldConfig = changedProps.get("_config") as
      ThermostatCardConfig | undefined;

    if (
      !oldHass ||
      !oldConfig ||
      oldHass.themes !== this.hass.themes ||
      oldConfig.theme !== this._config.theme
    ) {
      applyThemesOnElement(this, this.hass.themes, this._config.theme);
    }
  }

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }
    const stateObj = this.hass.states[this._config.entity];

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this.hass.localize, this.hass.config)}
        </hui-warning>
      `;
    }
    const domain = computeDomain(stateObj.entity_id);

    const name = this.hass.formatEntityName(stateObj, this._config.name);

    const color = stateColorCss(stateObj);

    const controlMaxWidth = this._resizeController.value
      ? `${this._resizeController.value}px`
      : undefined;

    return html`
      <ha-card role="group" aria-labelledby="title">
        <p class="title" id="title">${name}</p>
        <div class="container" ${this._resizeController.target()}>
          ${
            domain === "water_heater"
              ? html` <ha-state-control-water_heater-temperature
                  style=${styleMap({
                    maxWidth: controlMaxWidth,
                  })}
                  prevent-interaction-on-scroll
                  show-current
                  .stateObj=${stateObj}
                ></ha-state-control-water_heater-temperature>`
              : html` <ha-state-control-climate-temperature
                  style=${styleMap({
                    maxWidth: controlMaxWidth,
                  })}
                  prevent-interaction-on-scroll
                  .showCurrentAsPrimary=${this._config.show_current_as_primary}
                  show-secondary
                  .stateObj=${stateObj}
                ></ha-state-control-climate-temperature>`
          }
        </div>
        <ha-icon-button
          class="more-info"
          .label=${this.hass!.localize(
            "ui.panel.lovelace.cards.show_more_info"
          )}
          .path=${mdiDotsVertical}
          @click=${this._handleMoreInfo}
          tabindex="0"
        ></ha-icon-button>
        ${
          this._config.features?.length
            ? html`<hui-card-features
                style=${styleMap({
                  "--feature-color": color,
                })}
                .hass=${this.hass}
                .context=${this._featureContext}
                .features=${this._config.features}
              ></hui-card-features>`
            : nothing
        }
      </ha-card>
    `;
  }

  public getGridOptions(): LovelaceGridOptions {
    const columns = 12;
    let rows = 5;
    let min_rows = 2;
    const min_columns = 6;
    if (this._config?.features?.length) {
      const featureHeight = Math.ceil((this._config.features.length * 2) / 3);
      rows += featureHeight;
      min_rows += featureHeight;
    }
    return {
      columns,
      rows,
      min_columns,
      min_rows,
    };
  }

  static styles = css`
    :host {
      position: relative;
      display: block;
      height: 100%;
    }
    ha-card {
      position: relative;
      height: 100%;
      width: 100%;
      padding: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
    }

    .title {
      width: 100%;
      font-size: var(--ha-font-size-l);
      line-height: var(--ha-line-height-expanded);
      padding: 8px 30px 8px 30px;
      margin: 0;
      text-align: center;
      box-sizing: border-box;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: none;
    }

    .container {
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      max-width: 100%;
      box-sizing: border-box;
      flex: 1;
    }

    .container:before {
      content: "";
      display: block;
      padding-top: 100%;
    }

    .container > * {
      padding: 8px;
    }

    .more-info {
      position: absolute;
      cursor: pointer;
      top: 0;
      right: 0;
      inset-inline-end: 0px;
      inset-inline-start: initial;
      border-radius: var(--ha-border-radius-pill);
      color: var(--secondary-text-color);
      direction: var(--direction);
    }

    hui-card-features {
      width: 100%;
      flex: none;
      padding: 0 12px 12px 12px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-thermostat-card": HuiThermostatCard;
  }
}
