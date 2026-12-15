import type { ContextType } from "@lit/context";
import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import {
  ALERT_DOMAINS,
  computeAlertColor,
  isAlertActive,
} from "../../../common/entity/alert_active";
import { computeDomain } from "../../../common/entity/compute_domain";
import { isValidEntityId } from "../../../common/entity/valid_entity_id";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../components/ha-relative-time";
import "../../../components/ha-state-icon";
import "../../../components/tile/ha-tile-container";
import "../../../components/tile/ha-tile-icon";
import "../../../components/tile/ha-tile-info";
import { configContext, formattersContext } from "../../../data/context";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type { HomeAssistant, HomeAssistantConfig } from "../../../types";
import { findEntities } from "../common/find-entities";
import { hasAction } from "../common/has-action";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type {
  LovelaceCard,
  LovelaceCardEditor,
  LovelaceGridOptions,
} from "../types";
import { hasTileCardAction } from "./tile/tile-card-helpers";
import { tileCardStyle } from "./tile/tile-card-style";
import type { AlertCardConfig } from "./types";

@customElement("hui-alert-card")
export class HuiAlertCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-alert-card-editor");

    return document.createElement("hui-alert-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): AlertCardConfig {
    const [entity] = findEntities(
      hass,
      1,
      entities,
      entitiesFallback,
      ALERT_DOMAINS
    );

    return { type: "alert", entity: entity || "" };
  }

  @property({ attribute: false }) public layout?: string;

  @state() private _config?: AlertCardConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  public setConfig(config: AlertCardConfig): void {
    if (
      !isValidEntityId(config.entity) ||
      (config.alert_color !== undefined &&
        typeof config.alert_color !== "string") ||
      (config.clear_color !== undefined &&
        typeof config.clear_color !== "string") ||
      (config.pulse !== undefined && typeof config.pulse !== "boolean")
    ) {
      throw new Error("Invalid configuration");
    }

    if (!ALERT_DOMAINS.includes(computeDomain(config.entity))) {
      throw new Error(
        `Specify an entity from within the ${ALERT_DOMAINS.join(", ")} domains`
      );
    }

    this._config = {
      tap_action: { action: "more-info" },
      ...config,
    };
  }

  public getCardSize(): number {
    return this._config?.vertical ? 2 : 1;
  }

  public getGridOptions(): LovelaceGridOptions {
    const vertical = Boolean(this._config?.vertical);

    return {
      columns: 6,
      rows: vertical ? 2 : 1,
      min_columns: vertical ? 3 : 6,
      min_rows: vertical ? 2 : 1,
    };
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

    const active = isAlertActive(stateObj);

    const color = computeAlertColor(
      stateObj,
      active
        ? (this._config.alert_color ?? "state")
        : (this._config.clear_color ?? "none")
    );

    const pulse = active && this._config.pulse === true;

    const areaName = this._formatters.formatEntityName(stateObj, {
      type: "area",
    });

    const fixedInfoHeight =
      this.layout === "grid" && this._config.grid_options?.rows !== "auto";

    return html`
      <ha-card
        class=${classMap({ pulse })}
        style=${styleMap({
          "--ha-alert-color": color,
          "--ha-alert-static-opacity": pulse
            ? undefined
            : "var(--ha-alert-pulse-opacity)",
        })}
      >
        <ha-tile-container
          .vertical=${Boolean(this._config.vertical)}
          .fixedInfoHeight=${fixedInfoHeight}
          .interactive=${hasTileCardAction(this._config)}
          .actionHandlerOptions=${{
            hasHold: hasAction(this._config.hold_action),
            hasDoubleClick: hasAction(this._config.double_tap_action),
          }}
          @action=${this._handleAction}
        >
          <ha-tile-icon slot="icon">
            <ha-state-icon
              slot="icon"
              .icon=${this._config.icon}
              .stateObj=${stateObj}
            ></ha-state-icon>
          </ha-tile-icon>
          <ha-tile-info slot="info">
            <span slot="primary"
              >${this._formatters.formatEntityName(
                stateObj,
                this._config.name
              )}</span
            >
            ${
              this._config.hide_state
                ? nothing
                : html`<span slot="secondary">
                    ${this._formatters.formatEntityState(stateObj)} ·
                    <ha-relative-time
                      .datetime=${stateObj.last_changed}
                      .format=${"short"}
                    ></ha-relative-time>
                    ${areaName ? html` · ${areaName}` : nothing}
                  </span>`
            }
          </ha-tile-info>
        </ha-tile-container>
      </ha-card>
    `;
  }

  private _handleAction(ev: ActionHandlerEvent): void {
    fireEvent(this, "hass-action", {
      config: this._config!,
      action: ev.detail.action!,
    });
  }

  static styles = [
    tileCardStyle,
    css`
      @keyframes pulse-opacity {
        from {
          opacity: 0;
        }
        to {
          opacity: var(--ha-pulse-opacity, 0.3);
        }
      }
      :host {
        --ha-alert-pulse-duration: 1s;
        --ha-alert-pulse-opacity: 0.3;
        --ha-alert-static-opacity: 0;
      }
      ha-card {
        position: relative;
        overflow: hidden;
        height: 100%;
        --tile-color: var(--ha-alert-color, var(--secondary-text-color));
      }
      ha-card::before {
        position: absolute;
        inset: 0;
        border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
        background-color: var(--ha-alert-color);
        content: "";
        opacity: var(--ha-alert-static-opacity);
        pointer-events: none;
      }
      ha-card.pulse::before {
        --ha-pulse-opacity: var(--ha-alert-pulse-opacity);
        animation: pulse-opacity var(--ha-alert-pulse-duration) ease-in-out
          infinite alternate;
      }
      ha-card:not(.pulse)::before {
        animation: none;
      }
      ha-tile-container {
        position: relative;
      }
      @media (prefers-reduced-motion: reduce) {
        ha-card::before,
        ha-card.pulse::before {
          animation: none;
          opacity: var(--ha-alert-pulse-opacity);
        }
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-alert-card": HuiAlertCard;
  }
}
