import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityStates,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/entity/state-badge";
import "../../../components/ha-card";
import "../../../components/ha-icon";
import "../../../components/ha-relative-time";
import {
  configContext,
  entitiesContext,
  formattersContext,
  uiContext,
} from "../../../data/context";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import type { EntityRegistryDisplayEntry } from "../../../data/entity/entity_registry";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type {
  CallServiceActionConfig,
  MoreInfoActionConfig,
} from "../../../data/lovelace/config/action";
import {
  SENSOR_DEVICE_CLASS_UPTIME,
  SENSOR_TIMESTAMP_DEVICE_CLASSES,
  parseDateSensorState,
} from "../../../data/sensor";
import type { Themes } from "../../../data/ws-themes";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantUI,
} from "../../../types";
import { actionHandler } from "../common/directives/action-handler-directive";
import { findEntities } from "../common/find-entities";
import { hasAction, hasAnyAction } from "../common/has-action";
import { applyDefaultColor } from "../common/entity-color-config";
import { processConfigEntities } from "../common/process-config-entities";
import "../components/hui-timestamp-display";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import "../components/hui-warning-element";
import type { LovelaceCard, LovelaceCardEditor } from "../types";
import { migrateGlanceCardConfig } from "./migrate-card-config";
import type { GlanceCardConfig, GlanceConfigEntity } from "./types";
import { TIMESTAMP_STATE_DOMAINS } from "../../../common/const";

export { migrateGlanceCardConfig };

@customElement("hui-glance-card")
export class HuiGlanceCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-glance-card-editor");
    return document.createElement("hui-glance-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): GlanceCardConfig {
    const includeDomains = ["sensor"];
    const maxEntities = 3;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFallback,
      includeDomains
    );

    return { type: "glance", entities: foundEntities };
  }

  @state() private _config?: GlanceCardConfig;

  @state() private _entityIds?: string[];

  @state()
  @consumeEntityStates({ entityIdPath: ["_entityIds"] })
  private _stateObjs?: Record<string, HassEntityState>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  @transform<
    HomeAssistant["entities"],
    Record<string, EntityRegistryDisplayEntry>
  >({
    transformer: function (this: HuiGlanceCard, entities) {
      return this._selectEntityEntries(entities);
    },
    watch: ["_entityIds"],
  })
  private _entityEntries?: Record<string, EntityRegistryDisplayEntry>;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: ({ themes }) => themes,
  })
  private _themes!: Themes;

  private _configEntities?: GlanceConfigEntity[];

  public getCardSize(): number {
    const rowHeight =
      (this._config!.show_icon ? 1 : 0) +
      (this._config!.show_name ? 1 : 0) +
      (this._config!.show_state ? 1 : 0);

    const numRows = Math.ceil(
      this._configEntities!.length / (this._config!.columns || 5)
    );

    return (this._config!.title ? 2 : 0) + rowHeight * numRows;
  }

  public setConfig(config: GlanceCardConfig): void {
    const migratedConfig = migrateGlanceCardConfig(config);
    this._config = {
      show_name: true,
      show_state: true,
      show_icon: true,
      color: "state",
      ...migratedConfig,
    };
    const cardColor = this._config.color;
    const entities = processConfigEntities(migratedConfig.entities).map(
      (entityConf) =>
        applyDefaultColor(
          {
            hold_action: { action: "more-info" } as MoreInfoActionConfig,
            ...entityConf,
          },
          cardColor
        )
    );

    for (const entity of entities) {
      if (
        (entity.tap_action &&
          entity.tap_action.action === "call-service" &&
          !entity.tap_action.service) ||
        (entity.hold_action &&
          entity.hold_action.action === "call-service" &&
          !(entity.hold_action as CallServiceActionConfig).service)
      ) {
        throw new Error(
          'Missing required property "service" when tap_action or hold_action is call-service'
        );
      }
    }

    const columns =
      migratedConfig.columns || Math.min(migratedConfig.entities.length, 5);
    this.style.setProperty("--glance-column-width", `${100 / columns}%`);

    this._configEntities = entities;
    this._entityIds = entities.map((entityConf) => entityConf.entity);
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }
    const { title } = this._config;

    return html`
      <ha-card .header=${title}>
        <div class=${classMap({ entities: true, "no-header": !title })}>
          ${this._configEntities!.map((entityConf) =>
            this._renderEntity(entityConf)
          )}
        </div>
      </ha-card>
    `;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (!this._config || !this._themes) {
      return;
    }
    if (!changedProps.has("_themes") && !changedProps.has("_config")) {
      return;
    }
    const oldThemes = changedProps.get("_themes") as Themes | undefined;
    const oldConfig = changedProps.get("_config") as
      GlanceCardConfig | undefined;

    if (
      (changedProps.has("_themes") &&
        (!oldThemes || oldThemes !== this._themes)) ||
      (changedProps.has("_config") &&
        (!oldConfig || oldConfig.theme !== this._config.theme))
    ) {
      applyThemesOnElement(this, this._themes, this._config.theme);
    }
  }

  static styles = css`
    ha-card {
      height: 100%;
    }
    .entities {
      display: flex;
      padding: 0 16px 4px;
      flex-wrap: wrap;
      box-sizing: border-box;
      align-items: center;
      align-content: center;
    }
    .entities.no-header {
      padding-top: 16px;
    }
    .entity {
      box-sizing: border-box;
      padding: 0 4px;
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-bottom: 12px;
      width: var(--glance-column-width, 20%);
    }
    .entity.action {
      cursor: pointer;
    }
    .entity:focus {
      outline: none;
      background: var(--divider-color);
      border-radius: var(--ha-border-radius-lg);
      padding: 4px;
      margin-top: -4px;
      margin-bottom: 8px;
    }
    .entity div {
      width: 100%;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .name {
      min-height: var(--ha-line-height-normal);
    }
    .warning {
      cursor: default;
      position: relative;
      padding: 8px;
      width: calc(var(--glance-column-width, 20%) - 4px);
      margin: 0 2px;
    }
    .warning::before {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      opacity: 0.12;
      pointer-events: none;
      content: "";
      border-radius: var(--ha-border-radius-sm);
      background-color: var(--warning-color);
    }
    state-badge {
      margin: 8px 0;
    }
    hui-warning-element {
      padding: 8px;
    }
  `;

  /** Reuses the previous record while every selected entry is unchanged. */
  private _selectEntityEntries(
    entities: HomeAssistant["entities"] | undefined
  ): Record<string, EntityRegistryDisplayEntry> | undefined {
    if (!this._entityIds || !entities) {
      return undefined;
    }
    const next: Record<string, EntityRegistryDisplayEntry> = {};
    for (const id of this._entityIds) {
      const entry = entities[id];
      if (entry !== undefined) {
        next[id] = entry;
      }
    }
    const previous = this._entityEntries;
    if (!previous) {
      return next;
    }
    const nextKeys = Object.keys(next);
    if (
      Object.keys(previous).length === nextKeys.length &&
      nextKeys.every((key) => previous[key] === next[key])
    ) {
      return previous;
    }
    return next;
  }

  private _renderEntity(entityConf: GlanceConfigEntity): TemplateResult {
    const stateObj = this._stateObjs?.[entityConf.entity];

    if (!stateObj) {
      return html`<div class="entity warning">
        ${
          this._config!.show_name
            ? html`
                <div class="name">
                  ${createEntityNotFoundWarning(this._localize, this._hassConfig)}
                </div>
              `
            : ""
        }
        ${
          this._config!.show_icon
            ? html` <hui-warning-element
                .label=${createEntityNotFoundWarning(this._localize, this._hassConfig)}
              ></hui-warning-element>`
            : ""
        }
        <div>${this._config!.show_state ? entityConf.entity : ""}</div>
      </div>`;
    }

    const name = this._formatters.formatEntityName(stateObj, entityConf.name);
    const domain = computeDomain(entityConf.entity);
    const date =
      domain === "sensor" && entityConf.time_format
        ? parseDateSensorState(stateObj)
        : undefined;

    return html`
      <div
        class=${classMap({ entity: true, action: hasAnyAction(entityConf) })}
        .config=${entityConf}
        @action=${this._handleAction}
        .actionHandler=${actionHandler({
          hasHold: hasAction(entityConf.hold_action),
          hasDoubleClick: hasAction(entityConf.double_tap_action),
        })}
        tabindex=${ifDefined(
          !entityConf.tap_action || hasAction(entityConf.tap_action)
            ? "0"
            : undefined
        )}
      >
        ${
          this._config!.show_name
            ? html` <div class="name" .title=${name}>${name}</div> `
            : ""
        }
        ${
          this._config!.show_icon
            ? html`
                <state-badge
                  .stateObj=${stateObj}
                  .overrideIcon=${entityConf.icon}
                  .overrideImage=${entityConf.image}
                  .color=${entityConf.color}
                ></state-badge>
              `
            : ""
        }
        ${
          this._config!.show_state && entityConf.show_state !== false
            ? html`
                <div>
                  ${
                    (date ||
                      TIMESTAMP_STATE_DOMAINS.has(domain) ||
                      (domain === "sensor" &&
                        SENSOR_TIMESTAMP_DEVICE_CLASSES.includes(
                          stateObj.attributes.device_class
                        ))) &&
                    stateObj.state !== UNAVAILABLE &&
                    stateObj.state !== UNKNOWN
                      ? html`
                          <hui-timestamp-display
                            .ts=${date ?? new Date(stateObj.state)}
                            .dateOnly=${!!date}
                            .format=${
                              entityConf.time_format ??
                              (stateObj.attributes.device_class ===
                              SENSOR_DEVICE_CLASS_UPTIME
                                ? "total"
                                : undefined)
                            }
                            capitalize
                          ></hui-timestamp-display>
                        `
                      : entityConf.show_last_changed
                        ? html`
                            <ha-relative-time
                              .datetime=${stateObj.last_changed}
                              capitalize
                            ></ha-relative-time>
                          `
                        : this._formatters.formatEntityState(stateObj)
                  }
                </div>
              `
            : ""
        }
      </div>
    `;
  }

  private _handleAction(
    ev: HASSDomCurrentTargetEvent<
      HTMLElement & { config: GlanceConfigEntity }
    > &
      ActionHandlerEvent
  ) {
    const { config } = ev.currentTarget;
    fireEvent(this, "hass-action", { config, action: ev.detail.action });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-glance-card": HuiGlanceCard;
  }
}
