import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { mainWindow } from "../../../../common/dom/get_main_window";
import { extractSearchParam } from "../../../../common/url/search-params";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/list/ha-list-nav";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/ha-icon-next";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { HomeKitEntityOptions } from "../../../../data/homekit";
import { fetchHomeKitEntityOptions } from "../../../../data/homekit";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import "../../../../layouts/hass-subpage";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { PreventUnsavedMixin } from "../../../../mixins/prevent-unsaved-mixin";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../../types";
import {
  APPLE_HOME_PATH,
  appleHomeErrorMessage,
  confirmDiscardChanges,
  entityName,
  leavePage,
} from "./apple-home-helpers";
import { appleHomePageStyles } from "./apple-home-styles";
import "./ha-apple-home-option-rows";
import type { HaAppleHomeOptionRows } from "./ha-apple-home-option-rows";

/**
 * The HomeKit options of one bridged entity, or the Video stream subpage of
 * a camera paired on its own.
 */
@customElement("ha-apple-home-entity-options")
class HaAppleHomeEntityOptions extends PreventUnsavedMixin(
  DirtyStateProviderMixin<Record<string, unknown>, "options">()(LitElement)
) {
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

  @state() private _saving = false;

  @state() private _options?: HomeKitEntityOptions;

  @state() private _error?: string;

  @state() private _videoStream = false;

  @query("ha-apple-home-option-rows[form]")
  private _form?: HaAppleHomeOptionRows;

  public connectedCallback() {
    super.connectedCallback();
    this._locationChanged();
    mainWindow.addEventListener("location-changed", this._locationChanged);
    mainWindow.addEventListener("popstate", this._locationChanged);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    mainWindow.removeEventListener("location-changed", this._locationChanged);
    mainWindow.removeEventListener("popstate", this._locationChanged);
  }

  // The router keeps this page when only the query changes
  private _locationChanged = () => {
    this._videoStream = extractSearchParam("group") === "video_stream";
  };

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("itemId") && this.itemId) {
      // The video stream form brings its changes
      this._initDirtyTracking({ type: "deep" });
      this._fetchOptions();
    }
  }

  private async _fetchOptions() {
    this._options = undefined;
    this._error = undefined;
    const entityId = this.itemId;
    try {
      const options = await fetchHomeKitEntityOptions(this._api, entityId);
      // Another entity may be shown by now
      if (this.itemId === entityId) {
        this._options = options;
      }
    } catch (err: any) {
      if (this.itemId === entityId) {
        this._error = appleHomeErrorMessage(this._i18n.localize, err);
      }
    }
  }

  private _optionsChanged(ev: HASSDomEvent<{ options: HomeKitEntityOptions }>) {
    this._options = ev.detail.options;
  }

  protected render() {
    const localize = this._i18n.localize;
    const name = entityName(this._states, this._formatEntityName, this.itemId);
    const videoStream = this._videoStream;
    return html`
      <hass-subpage
        .backCallback=${this._back}
        .header=${
          videoStream
            ? localize("ui.panel.config.apple_home.options.video_stream")
            : name
        }
        .narrow=${this.narrow}
      >
        <div class="content">
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
          }
          ${
            videoStream
              ? html`<ha-card>
                  <div class="card-content list">
                    <ha-apple-home-option-rows
                      form
                      .entityId=${this.itemId}
                      .options=${this._options}
                      .loadFailed=${Boolean(this._error)}
                      .groups=${["video_stream"]}
                      @apple-home-options-changed=${this._optionsChanged}
                    ></ha-apple-home-option-rows>
                  </div>
                  <div class="card-actions">
                    <ha-button
                      .loading=${this._saving}
                      .disabled=${!this.isDirtyState}
                      @click=${this._save}
                    >
                      ${localize("ui.common.save")}
                    </ha-button>
                  </div>
                </ha-card>`
              : html`
                  <ha-card>
                    <div class="card-header">
                      ${localize("ui.panel.config.apple_home.options.card_title")}
                    </div>
                    <div class="card-content list">
                      <ha-apple-home-option-rows
                        .entityId=${this.itemId}
                        .options=${this._options}
                        .loadFailed=${Boolean(this._error)}
                        .groups=${["options"]}
                        @apple-home-options-changed=${this._optionsChanged}
                      ></ha-apple-home-option-rows>
                      ${
                        // A camera on a bridge has them too
                        this._options?.fields.some(
                          (field) => field.group === "video_stream"
                        )
                          ? html`<ha-list-nav>
                              <ha-list-item-button
                                href=${`${APPLE_HOME_PATH}/entity/${this.itemId}?group=video_stream`}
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
                              </ha-list-item-button>
                            </ha-list-nav>`
                          : nothing
                      }
                    </div>
                  </ha-card>
                  <ha-card>
                    <div class="card-header">
                      ${localize("ui.panel.config.apple_home.options.linked")}
                    </div>
                    <div class="card-content list">
                      <ha-apple-home-option-rows
                        .entityId=${this.itemId}
                        .options=${this._options}
                        .loadFailed=${Boolean(this._error)}
                        .groups=${["linked"]}
                        @apple-home-options-changed=${this._optionsChanged}
                      ></ha-apple-home-option-rows>
                    </div>
                  </ha-card>
                `
          }
        </div>
      </hass-subpage>
    `;
  }

  private async _save() {
    this._saving = true;
    try {
      await this._form?.save();
    } finally {
      this._saving = false;
    }
  }

  protected async promptDiscardChanges(): Promise<boolean> {
    return confirmDiscardChanges(this, this._i18n.localize, false);
  }

  private _back = () =>
    leavePage(this, this._i18n.localize, this.isDirtyState, APPLE_HOME_PATH);

  static get styles(): CSSResultGroup {
    return [haStyle, appleHomePageStyles];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-entity-options": HaAppleHomeEntityOptions;
  }
}
