import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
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
import { hasAction } from "../common/has-action";
import "../components/hui-image";
import type { HuiImage } from "../components/hui-image";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { LovelaceCard, LovelaceCardEditor } from "../types";
import type { PictureEntityCardConfig } from "./types";

export const STUB_IMAGE =
  "https://demo.home-assistant.io/stub_config/bedroom.png";

@customElement("hui-picture-entity-card")
class HuiPictureEntityCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-picture-entity-card-editor");
    return document.createElement("hui-picture-entity-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): PictureEntityCardConfig {
    const maxEntities = 1;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFallback,
      ["light", "switch"]
    );

    return {
      type: "picture-entity",
      entity: foundEntities[0] || "",
      image: STUB_IMAGE,
    };
  }

  public static getDefaultConfig(): Partial<PictureEntityCardConfig> {
    return {
      show_name: true,
      show_state: true,
      camera_view: "auto",
      fit_mode: "cover",
    };
  }

  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ attribute: false }) public layout?: string;

  @state() private _config?: PictureEntityCardConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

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

  public getCardSize(): number {
    return 3;
  }

  public setConfig(config: PictureEntityCardConfig): void {
    if (!config || !config.entity) {
      throw new Error("Entity must be specified");
    }

    if (
      !["camera", "image", "person"].includes(computeDomain(config.entity)) &&
      !config.image &&
      !config.state_image &&
      !config.camera_image &&
      !config.show_entity_picture
    ) {
      throw new Error("No image source configured");
    }

    this._config = {
      show_name: true,
      show_state: true,
      tap_action: { action: "more-info" },
      ...config,
    };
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
      PictureEntityCardConfig | undefined;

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

    const stateObj = this._stateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    const name = this._formatters.formatEntityName(stateObj, this._config.name);
    const entityState = this._formatters.formatEntityState(stateObj);

    let footer: TemplateResult | string = "";
    if (this._config.show_name && this._config.show_state) {
      footer = html`
        <div class="footer both">
          <div class="name">${name}</div>
          <div class="state">${entityState}</div>
        </div>
      `;
    } else if (this._config.show_name) {
      footer = html`<div class="footer single">${name}</div>`;
    } else if (this._config.show_state) {
      footer = html`<div class="footer single">${entityState}</div>`;
    }

    const domain: string = computeDomain(this._config.entity);
    let image: string | undefined;

    // When show_entity_picture is enabled, try entity_picture first
    if (this._config.show_entity_picture) {
      image =
        stateObj.attributes.entity_picture_local ||
        stateObj.attributes.entity_picture;
    }

    // Fall back to configured image
    if (!image) {
      image =
        (typeof this._config?.image === "object" &&
          this._config.image.media_content_id) ||
        (this._config.image as string | undefined);
    }

    if (!image) {
      switch (domain) {
        case "image":
          image = computeImageUrl(stateObj as ImageEntity);
          break;
        case "person":
          if ((stateObj as PersonEntity).attributes.entity_picture) {
            image = (stateObj as PersonEntity).attributes.entity_picture;
          }
          break;
      }
    }

    const ignoreAspectRatio =
      this.layout === "grid" &&
      typeof this._config.grid_options?.rows === "number";

    const hasTapAction =
      hasAction(this._config.tap_action) ||
      Boolean(!this._config.tap_action && this._config.entity);

    return html`
      <ha-card>
        <div
          class="image-container ${classMap({
            clickable: hasTapAction,
          })}"
          @action=${this._handleAction}
          .actionHandler=${actionHandler({
            hasHold: hasAction(this._config!.hold_action),
            hasDoubleClick: hasAction(this._config!.double_tap_action),
          })}
          tabindex=${ifDefined(hasTapAction ? "0" : undefined)}
          role=${ifDefined(hasTapAction ? "0" : undefined)}
        >
          <hui-image
            .hass=${this.hass}
            .image=${image}
            .stateImage=${this._config.state_image}
            .stateFilter=${this._config.state_filter}
            .cameraImage=${
              domain === "camera"
                ? this._config.entity
                : this._config.camera_image
            }
            .cameraView=${this._config.camera_view}
            .entity=${this._config.entity}
            .aspectRatio=${
              ignoreAspectRatio ? undefined : this._config.aspect_ratio
            }
            .fitMode=${this._config.fit_mode}
          ></hui-image>
        </div>
        ${footer}
      </ha-card>
    `;
  }

  static styles = css`
    ha-card {
      min-height: 75px;
      overflow: hidden;
      position: relative;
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

    .footer {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;

      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: var(
        --ha-picture-card-background-color,
        rgba(0, 0, 0, 0.3)
      );
      padding: 16px;
      font-size: var(--ha-font-size-l);
      line-height: 16px;
      color: var(--ha-picture-card-text-color, white);
      pointer-events: none;
    }

    .both {
      display: flex;
      justify-content: space-between;
      gap: var(--ha-space-2);
    }

    .both .name {
      min-width: 0;
      overflow-x: clip;
      text-overflow: ellipsis;
    }

    .both .state {
      flex-shrink: 0;
    }

    .single {
      text-align: center;
    }
  `;

  private _handleAction(ev: ActionHandlerEvent) {
    fireEvent(this, "hass-action", {
      config: this._config!,
      action: ev.detail.action,
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-picture-entity-card": HuiPictureEntityCard;
  }
}
