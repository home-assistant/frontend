import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import "../../../../components/ha-alert";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-next";
import "../../../../components/ha-svg-icon";
import "../../../../components/item/ha-list-item-button";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type {
  HomeKitAccessory,
  HomeKitEntityOptions,
  HomeKitOverview,
} from "../../../../data/homekit";
import { fetchHomeKitEntityOptions } from "../../../../data/homekit";
import "../../../../layouts/hass-loading-screen";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../../types";
import {
  accessoryIcon,
  accessoryName,
  APPLE_HOME_PATH,
  appleHomeErrorMessage,
  entityName,
  leaveWhenGone,
  pairingStatus,
} from "./apple-home-helpers";
import { appleHomePageStyles } from "./apple-home-styles";
import "./ha-apple-home-cards";
import "./ha-apple-home-option-rows";
import "./ha-apple-home-pairing";

const KINDS = {
  camera: "ui.panel.config.apple_home.accessory.kind_camera",
  lock: "ui.panel.config.apple_home.accessory.kind_lock",
  media_player: "ui.panel.config.apple_home.accessory.kind_tv",
  remote: "ui.panel.config.apple_home.accessory.kind_remote",
} as const;

/** A TV, camera, lock or remote, paired on its own. */
@customElement("ha-apple-home-accessory")
class HaAppleHomeAccessory extends LitElement {
  @property({ attribute: false }) public overview?: HomeKitOverview;

  @property({ attribute: false }) public itemId = "";

  @property({ type: Boolean }) public narrow = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: (value) => value?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _options?: HomeKitEntityOptions;

  @state() private _error?: string;

  /** The entity whose options were fetched */
  private _optionsEntityId?: string;

  private _entityName = (entityId: string) =>
    entityName(this._states, this._formatEntityName, entityId);

  private get _accessory(): HomeKitAccessory | undefined {
    return this.overview?.accessories.find((a) => a.entry_id === this.itemId);
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    if (!changedProps.has("overview") && !changedProps.has("itemId")) {
      return;
    }
    const entityId = this._accessory?.entity_id;
    if (entityId && entityId !== this._optionsEntityId) {
      this._optionsEntityId = entityId;
      this._fetchOptions(entityId);
    }
  }

  private async _fetchOptions(entityId: string) {
    this._options = undefined;
    this._error = undefined;
    try {
      const options = await fetchHomeKitEntityOptions(this._api, entityId);
      // Another accessory may be shown by now
      if (this._optionsEntityId === entityId) {
        this._options = options;
      }
    } catch (err: any) {
      if (this._optionsEntityId === entityId) {
        this._error = appleHomeErrorMessage(this._i18n.localize, err);
      }
    }
  }

  private _optionsChanged(ev: HASSDomEvent<{ options: HomeKitEntityOptions }>) {
    this._options = ev.detail.options;
  }

  private _leaving?: ReturnType<typeof setTimeout>;

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (this.overview && !this._accessory && !this._leaving) {
      this._leaving = leaveWhenGone(this, () => {
        this._leaving = undefined;
        return Boolean(this.overview) && !this._accessory;
      });
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._leaving);
    this._leaving = undefined;
  }

  protected render(): TemplateResult {
    const accessory = this._accessory;
    if (!accessory) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }
    const localize = this._i18n.localize;
    const name = accessoryName(this._entityName, accessory);
    const entityId = accessory.entity_id;
    const domain = entityId ? computeDomain(entityId) : undefined;
    const kind = domain
      ? (KINDS[domain] as (typeof KINDS)[keyof typeof KINDS] | undefined)
      : undefined;
    return html`
      <hass-subpage
        back-path=${APPLE_HOME_PATH}
        .header=${name}
        .narrow=${this.narrow}
      >
        <div class="content">
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
          }
          <ha-card>
            <div class="status">
              <ha-svg-icon
                class="status-icon"
                .path=${accessoryIcon(accessory.entity_id)}
              ></ha-svg-icon>
              <div class="grow">
                <h2>${name}</h2>
                <p class="secondary">
                  <span class="dot ${accessory.paired ? "on" : "off"}"></span>
                  ${pairingStatus(localize, accessory)}
                </p>
              </div>
            </div>
            ${
              !accessory.paired && accessory.setup_code
                ? html`<div class="pairing">
                    <ha-apple-home-pairing
                      .entry=${accessory}
                    ></ha-apple-home-pairing>
                  </div>`
                : nothing
            }
          </ha-card>

          ${
            kind && entityId
              ? html`<ha-card>
                  <div class="card-header">${localize(kind)}</div>
                  <div class="card-content list">
                    <ha-apple-home-option-rows
                      .entityId=${entityId}
                      .options=${this._options}
                      .loadFailed=${Boolean(this._error)}
                      .groups=${["options"]}
                      .exclude=${["name"]}
                      @apple-home-options-changed=${this._optionsChanged}
                    ></ha-apple-home-option-rows>
                    ${
                      domain === "camera"
                        ? html`<ha-list-item-button
                            href=${`${APPLE_HOME_PATH}/entity/${entityId}?group=video_stream`}
                          >
                            <span slot="headline"
                              >${localize(
                                "ui.panel.config.apple_home.options.video_stream"
                              )}</span
                            >
                            <span slot="supporting-text"
                              >${localize(
                                "ui.panel.config.apple_home.options.video_stream_text"
                              )}</span
                            >
                            <ha-icon-next slot="end"></ha-icon-next>
                          </ha-list-item-button>`
                        : nothing
                    }
                  </div>
                </ha-card>`
              : nothing
          }
          <ha-apple-home-entry-settings
            .overview=${this.overview}
            .entry=${accessory}
          >
            ${
              entityId
                ? html`<ha-apple-home-option-rows
                    .entityId=${entityId}
                    .options=${this._options}
                    .loadFailed=${Boolean(this._error)}
                    .groups=${["linked"]}
                    @apple-home-options-changed=${this._optionsChanged}
                  ></ha-apple-home-option-rows>`
                : nothing
            }
          </ha-apple-home-entry-settings>
        </div>
      </hass-subpage>
    `;
  }

  static get styles(): CSSResultGroup {
    return [haStyle, appleHomePageStyles];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-accessory": HaAppleHomeAccessory;
  }
}
