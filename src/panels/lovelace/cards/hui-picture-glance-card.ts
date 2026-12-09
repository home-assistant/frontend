import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { DOMAINS_TOGGLE } from "../../../common/const";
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
import { stateActive } from "../../../common/entity/state_active";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../components/ha-icon-button";
import "../../../components/ha-state-icon";
import {
  configContext,
  formattersContext,
  uiContext,
} from "../../../data/context";
import type { ImageEntity } from "../../../data/image";
import { computeImageUrl } from "../../../data/image";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type { PersonEntity } from "../../../data/person";
import type { Themes } from "../../../data/ws-themes";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantUI,
} from "../../../types";
import { actionHandler } from "../common/directives/action-handler-directive";
import { findEntities } from "../common/find-entities";
import type { ActionConfigParams } from "../common/handle-action";
import { hasAction } from "../common/has-action";
import { processConfigEntities } from "../common/process-config-entities";
import "../components/hui-image";
import type { HuiImage } from "../components/hui-image";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import "../components/hui-warning-element";
import type { LovelaceCard, LovelaceCardEditor } from "../types";
import type {
  PictureGlanceCardConfig,
  PictureGlanceEntityConfig,
} from "./types";

@customElement("hui-picture-glance-card")
class HuiPictureGlanceCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-picture-glance-card-editor");
    return document.createElement("hui-picture-glance-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): PictureGlanceCardConfig {
    const maxEntities = 2;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFallback,
      ["sensor", "binary_sensor"]
    );

    return {
      type: "picture-glance",
      title: "Kitchen",
      image: "https://demo.home-assistant.io/stub_config/kitchen.png",
      entities: foundEntities,
    };
  }

  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public layout?: string;

  @state() private _config?: PictureGlanceCardConfig;

  @state() protected _entityIds?: string[];

  @state()
  @consumeEntityStates({ entityIdPath: ["_entityIds"] })
  private _stateObjs?: Record<string, HassEntityState>;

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

  @query("hui-image") private _image?: HuiImage;

  private _entitiesDialog?: PictureGlanceEntityConfig[];

  private _entitiesToggle?: PictureGlanceEntityConfig[];

  public getCardSize(): number {
    return 3;
  }

  public setConfig(config: PictureGlanceCardConfig): void {
    if (
      !config ||
      !config.entities ||
      !Array.isArray(config.entities) ||
      !(
        config.image ||
        config.image_entity ||
        config.camera_image ||
        config.state_image
      ) ||
      (config.state_image && !config.entity)
    ) {
      throw new Error("Invalid configuration");
    }

    const entities = processConfigEntities(config.entities);
    this._entitiesDialog = [];
    this._entitiesToggle = [];

    entities.forEach((item) => {
      if (
        config.force_dialog ||
        !DOMAINS_TOGGLE.has(computeDomain(item.entity))
      ) {
        this._entitiesDialog!.push(item);
      } else {
        this._entitiesToggle!.push(item);
      }
    });

    this._entityIds = [
      ...(config.image_entity ? [config.image_entity] : []),
      ...entities.map((item) => item.entity),
    ];
    this._config = config;
  }

  protected shouldUpdate(changedProps: PropertyValues<this>): boolean {
    if (this._image) {
      this._image.hass = this.hass;
    }
    return changedProps.size > 1 || !changedProps.has("hass");
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (!this._config || !this._themes) {
      return;
    }
    const oldConfig = changedProps.get("_config") as
      PictureGlanceCardConfig | undefined;

    if (
      changedProps.has("_themes") ||
      (changedProps.has("_config") && oldConfig?.theme !== this._config.theme)
    ) {
      applyThemesOnElement(this, this._themes, this._config.theme);
    }
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    let image: string | undefined =
      (typeof this._config?.image === "object" &&
        this._config.image.media_content_id) ||
      (this._config.image as string | undefined);
    if (this._config.image_entity) {
      const stateObj = this._stateObjs?.[this._config.image_entity] as
        ImageEntity | PersonEntity | undefined;
      if (stateObj) {
        const domain: string = computeDomain(this._config.image_entity);
        switch (domain) {
          case "image":
            image = computeImageUrl(stateObj as ImageEntity) ?? image;
            break;
          case "person":
            if ((stateObj as PersonEntity).attributes?.entity_picture) {
              image = (stateObj as PersonEntity).attributes.entity_picture;
            }
            break;
        }
      } else if (
        !image &&
        !this._config.camera_image &&
        !this._config.state_image
      ) {
        return html`
          <hui-warning>
            ${createEntityNotFoundWarning(this._localize, this._hassConfig)}
          </hui-warning>
        `;
      }
    }

    const ignoreAspectRatio =
      this.layout === "grid" &&
      typeof this._config.grid_options?.rows === "number";

    const hasTapAction =
      hasAction(this._config.tap_action) ||
      Boolean(
        !this._config.tap_action &&
        (this._config.camera_image ||
          this._config.image_entity ||
          this._config.entity)
      );

    return html`
      <ha-card>
        <div
          class="image-container ${classMap({
            clickable:
              hasTapAction ||
              hasAction(this._config.hold_action) ||
              hasAction(this._config.double_tap_action),
          })}"
          @action=${this._handleAction}
          .actionHandler=${actionHandler({
            hasTap: hasTapAction,
            hasHold: hasAction(this._config.hold_action),
            hasDoubleClick: hasAction(this._config.double_tap_action),
          })}
          tabindex=${ifDefined(hasTapAction ? "0" : undefined)}
          role=${ifDefined(hasTapAction ? "button" : undefined)}
          .config=${this._config}
        >
          <hui-image
            .hass=${this.hass}
            .image=${image}
            .stateImage=${this._config.state_image}
            .stateFilter=${this._config.state_filter}
            .cameraImage=${this._config.camera_image}
            .cameraView=${this._config.camera_view}
            .entity=${this._config.entity}
            .fitMode=${this._config.fit_mode}
            .aspectRatio=${
              ignoreAspectRatio ? undefined : this._config.aspect_ratio
            }
          ></hui-image>
        </div>
        <div class="box">
          ${
            this._config.title
              ? html`<div class="title">${this._config.title}</div>`
              : ""
          }
          <div class="row">
            ${this._entitiesDialog!.map((entityConf) =>
              this._renderEntity(entityConf, true)
            )}
          </div>
          <div class="row">
            ${this._entitiesToggle!.map((entityConf) =>
              this._renderEntity(entityConf, false)
            )}
          </div>
        </div>
      </ha-card>
    `;
  }

  private _renderEntity(
    entityConf: PictureGlanceEntityConfig,
    dialog: boolean
  ): TemplateResult {
    const stateObj = this._stateObjs?.[entityConf.entity];

    entityConf = {
      tap_action: { action: dialog ? "more-info" : "toggle" },
      hold_action: { action: "more-info" },
      ...entityConf,
    };

    if (!stateObj) {
      return html`
        <hui-warning-element
          .label=${createEntityNotFoundWarning(this._localize, this._hassConfig)}
        ></hui-warning-element>
      `;
    }

    return html`
      <div class="wrapper">
        <ha-icon-button
          @action=${this._handleAction}
          .actionHandler=${actionHandler({
            hasHold: hasAction(entityConf.hold_action),
            hasDoubleClick: hasAction(entityConf.double_tap_action),
          })}
          tabindex=${ifDefined(
            !hasAction(entityConf.tap_action) ? "-1" : undefined
          )}
          .disabled=${!hasAction(entityConf.tap_action)}
          .config=${entityConf}
          class=${classMap({
            "state-on": stateActive(stateObj),
          })}
          .label=${`${this._formatters.formatEntityName(
            stateObj,
            entityConf.name
          )} : ${this._formatters.formatEntityState(stateObj)}`}
        >
          <ha-state-icon
            .icon=${entityConf.icon}
            .stateObj=${stateObj}
          ></ha-state-icon>
        </ha-icon-button>

        ${
          this._config!.show_state !== true && entityConf.show_state !== true
            ? html`<div class="state"></div>`
            : html`
                <div class="state">
                  ${
                    entityConf.attribute
                      ? html`
                          ${entityConf.prefix}${
                            stateObj.attributes[entityConf.attribute]
                          }${entityConf.suffix}
                        `
                      : this._formatters.formatEntityState(stateObj)
                  }
                </div>
              `
        }
      </div>
    `;
  }

  private _handleAction(
    ev: HASSDomCurrentTargetEvent<
      HTMLElement & { config: ActionConfigParams }
    > &
      ActionHandlerEvent
  ) {
    const { config } = ev.currentTarget;
    fireEvent(this, "hass-action", { config, action: ev.detail.action });
  }

  static styles = css`
    ha-card {
      position: relative;
      min-height: 48px;
      overflow: hidden;
      height: 100%;
      box-sizing: border-box;
    }
    .image-container {
      height: 100%;
    }
    .image-container.clickable {
      cursor: pointer;
    }
    hui-image {
      pointer-events: none;
      height: 100%;
    }
    .box {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: var(
        --ha-picture-card-background-color,
        rgba(0, 0, 0, 0.3)
      );
      padding: 4px 8px;
      display: flex;
      justify-content: space-between;
      flex-direction: row;
    }
    .box .title {
      font-weight: var(--ha-font-weight-medium);
      margin-left: 8px;
      margin-inline-start: 8px;
      margin-inline-end: initial;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
      font-size: var(--ha-font-size-l);
      line-height: var(--ha-line-height-expanded);
      color: var(--ha-picture-card-text-color, white);
      align-self: center;
    }
    ha-state-icon {
      font-size: 0;
    }
    ha-icon-button {
      --ha-icon-button-size: 40px;
      --ha-color-on-disabled-quiet: currentColor;
      color: var(--ha-picture-icon-button-color, #a9a9a9);
    }
    ha-icon-button.state-on {
      color: var(--ha-picture-icon-button-on-color, white);
    }
    hui-warning-element {
      padding: 0 8px;
    }
    .state {
      display: block;
      font-size: var(--ha-font-size-s);
      text-align: center;
      line-height: 12px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: var(--ha-picture-card-text-color, white);
    }
    .row {
      display: flex;
      flex-direction: row;
    }
    .wrapper {
      display: flex;
      flex-direction: column;
      width: 40px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-picture-glance-card": HuiPictureGlanceCard;
  }
}
