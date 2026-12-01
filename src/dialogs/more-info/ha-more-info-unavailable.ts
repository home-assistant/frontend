import {
  mdiCancel,
  mdiHelpCircleOutline,
  mdiPowerPlugOffOutline,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassEntity } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import "@home-assistant/components/card";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import { navigate } from "../../common/navigate";
import {
  adaptiveDialogModeContext,
  type DialogSheetMode,
} from "../../components/ha-adaptive-dialog";
import "../../components/ha-alert";
import "../../components/ha-button";
import "../../components/ha-empty-state";
import "../../components/ha-relative-time";
import type { ConfigEntry } from "../../data/config_entries";
import { ERROR_STATES } from "../../data/config_entries";
import {
  apiContext,
  configContext,
  configEntriesContext,
  formattersContext,
  internationalizationContext,
} from "../../data/context";
import { UNAVAILABLE, UNKNOWN } from "../../data/entity/entity";
import type { HistoryStates } from "../../data/history";
import type { ExtEntityRegistryEntry } from "../../data/entity/entity_registry";
import { updateEntityRegistryEntry } from "../../data/entity/entity_registry";
import { domainToName } from "../../data/integration";
import { renderConfigEntryError } from "../../panels/config/integrations/render-config-entry-error";
import { showAlertDialog } from "../generic/show-dialog-box";

/**
 * @element ha-more-info-unavailable
 * @summary Info view of an entity that has no state or that its integration
 * doesn't provide, with the reason and how to make it available again.
 */
@customElement("ha-more-info-unavailable")
export class HaMoreInfoUnavailable extends LitElement {
  @property({ attribute: false }) public entityId!: string;

  /** `undefined` while the entry loads, `null` when the entity isn't registered. */
  @property({ attribute: false }) public entry?: ExtEntityRegistryEntry | null;

  /** The `restored` state core keeps while the integration doesn't provide the entity. */
  @property({ attribute: false }) public stateObj?: HassEntity;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<ContextType<typeof configContext>, boolean>({
    transformer: ({ user }) => Boolean(user?.is_admin),
  })
  private _isAdmin = false;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: configEntriesContext, subscribe: true })
  private _configEntries?: ConfigEntry[];

  /** `null` when the history has no state from before. */
  @state() private _lastKnown?: { state: string; until: Date } | null;

  @state()
  @consume({ context: adaptiveDialogModeContext, subscribe: true })
  private _dialogMode?: DialogSheetMode;

  @state() private _enabling = false;

  private _lastKnownRequest = 0;

  @state() private _error?: string;

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    const platform = this.entry?.platform;
    if (platform && changedProps.get("entry")?.platform !== platform) {
      // Only the titles of loaded integrations are fetched by default
      this._i18n.loadBackendTranslation("title", platform);
    }
    if (
      changedProps.has("stateObj") &&
      changedProps.get("stateObj")?.last_changed !== this.stateObj?.last_changed
    ) {
      this._fetchLastKnown();
    }
  }

  private async _fetchLastKnown() {
    this._lastKnown = undefined;
    const request = ++this._lastKnownRequest;
    const stateObj = this.stateObj;
    if (!stateObj) {
      return;
    }
    const end = new Date(stateObj.last_changed);
    // Short periods first, as a sensor can write thousands of states a day
    for (const days of [1, 7, 30]) {
      let history: HistoryStates;
      try {
        // eslint-disable-next-line no-await-in-loop
        history = await this._api.callWS<HistoryStates>({
          type: "history/history_during_period",
          start_time: new Date(end.getTime() - days * 86400000).toISOString(),
          end_time: end.toISOString(),
          entity_ids: [stateObj.entity_id],
          minimal_response: true,
          no_attributes: true,
        });
      } catch (_err) {
        this._lastKnown = null;
        return;
      }
      if (request !== this._lastKnownRequest) {
        return;
      }
      const states = history[stateObj.entity_id] ?? [];
      for (let i = states.length - 1; i >= 0; i--) {
        if (states[i].s !== UNAVAILABLE && states[i].s !== UNKNOWN) {
          const next = states[i + 1];
          this._lastKnown = {
            state: states[i].s,
            until: next ? new Date((next.lc ?? next.lu) * 1000) : end,
          };
          return;
        }
      }
    }
    this._lastKnown = null;
  }

  protected render() {
    return html`
      <div
        class=${classMap({
          container: true,
          "bottom-sheet": this._dialogMode === "bottom-sheet",
        })}
      >
        ${this._renderContent()}
      </div>
    `;
  }

  private _renderContent() {
    // The dialog keeps the previous entity's entry while the next one loads
    if (
      this.entry === undefined ||
      (this.entry && this.entry.entity_id !== this.entityId)
    ) {
      return nothing;
    }

    const localize = this._i18n.localize;

    if (this.entry === null) {
      return html`
        <ha-empty-state
          .icon=${mdiHelpCircleOutline}
          .heading=${localize(
            "ui.dialogs.more_info_control.unavailable.not_found_title"
          )}
          .description=${localize(
            "ui.dialogs.more_info_control.unavailable.not_found"
          )}
        ></ha-empty-state>
      `;
    }

    const entry = this.entry;
    const integration = domainToName(localize, entry.platform);

    if (!entry.disabled_by) {
      const configEntry = entry.config_entry_id
        ? this._configEntries?.find(
            (item) => item.entry_id === entry.config_entry_id
          )
        : undefined;
      return html`
        <ha-empty-state
          .icon=${mdiPowerPlugOffOutline}
          .heading=${localize(
            "ui.dialogs.more_info_control.unavailable.not_provided_title"
          )}
          .description=${this._notProvidedDescription(integration, configEntry)}
        >
          ${this._renderDetails(configEntry)}
          ${this._isAdmin ? this._renderOpenIntegration() : nothing}
        </ha-empty-state>
      `;
    }

    const canEnable =
      entry.disabled_by === "user" || entry.disabled_by === "integration";

    return html`
      <ha-empty-state
        .icon=${mdiCancel}
        .heading=${localize(
          "ui.dialogs.more_info_control.unavailable.disabled_title"
        )}
        .description=${localize(
          `ui.dialogs.more_info_control.unavailable.disabled_by.${entry.disabled_by}`,
          { integration }
        )}
      >
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }
        ${
          !this._isAdmin
            ? nothing
            : canEnable
              ? html`
                  <ha-button
                    .loading=${this._enabling}
                    .disabled=${this._enabling}
                    @click=${this._enableEntry}
                  >
                    ${localize(
                      "ui.dialogs.more_info_control.unavailable.enable_entity"
                    )}
                  </ha-button>
                `
              : entry.disabled_by === "device" && entry.device_id
                ? html`
                    <ha-button appearance="plain" @click=${this._openDevice}>
                      ${localize(
                        "ui.dialogs.more_info_control.unavailable.open_device"
                      )}
                    </ha-button>
                  `
                : this._renderOpenIntegration()
        }
      </ha-empty-state>
    `;
  }

  private _notProvidedDescription(
    integration: string,
    configEntry?: ConfigEntry
  ) {
    const localize = this._i18n.localize;
    const key = "ui.dialogs.more_info_control.unavailable.integration_state";
    switch (configEntry?.state) {
      case "setup_retry":
        return localize(`${key}.setup_retry`, { integration });
      case "setup_error":
      case "migration_error":
        return localize(`${key}.setup_error`, { integration });
      case "setup_in_progress":
        return localize(`${key}.setup_in_progress`, { integration });
      case "not_loaded":
      case "failed_unload":
      case "unload_in_progress":
        return localize(`${key}.not_loaded`, { integration });
      default:
        return localize(
          this.stateObj
            ? `${key}.no_longer_provided`
            : "ui.dialogs.more_info_control.unavailable.not_provided",
          { integration }
        );
    }
  }

  private _renderDetails(configEntry?: ConfigEntry) {
    const localize = this._i18n.localize;
    const key = "ui.dialogs.more_info_control.unavailable.details";
    const reason =
      this._isAdmin &&
      configEntry?.reason &&
      ERROR_STATES.includes(configEntry.state)
        ? renderConfigEntryError(this._i18n, configEntry)
        : undefined;
    const since = this._lastKnown?.until ?? this.stateObj?.last_changed;
    if (!reason && !since) {
      return nothing;
    }
    return html`
      <hac-card>
        <dl>
          ${
            reason
              ? html`<div class="stacked">
                  <dt>${localize(`${key}.reason`)}</dt>
                  <dd>${reason}</dd>
                </div>`
              : nothing
          }
          ${
            since
              ? html`<div>
                  <dt>${localize(`${key}.unavailable_since`)}</dt>
                  <dd>
                    <ha-relative-time
                      .datetime=${since}
                      capitalize
                    ></ha-relative-time>
                  </dd>
                </div>`
              : nothing
          }
          ${
            this._lastKnown && this.stateObj
              ? html`<div>
                  <dt>${localize(`${key}.last_known_state`)}</dt>
                  <dd>
                    ${this._formatters.formatEntityState(
                      this.stateObj,
                      this._lastKnown.state
                    )}
                  </dd>
                </div>`
              : nothing
          }
        </dl>
      </hac-card>
    `;
  }

  private _renderOpenIntegration() {
    return html`
      <ha-button appearance="plain" @click=${this._openIntegration}>
        ${this._i18n.localize(
          "ui.dialogs.more_info_control.unavailable.open_integration"
        )}
      </ha-button>
    `;
  }

  private _openIntegration() {
    navigate(`/config/integrations/integration/${this.entry!.platform}`);
  }

  private _openDevice() {
    navigate(`/config/devices/device/${this.entry!.device_id}`);
  }

  private async _enableEntry() {
    this._error = undefined;
    this._enabling = true;
    try {
      const result = await updateEntityRegistryEntry(
        this._api.callWS,
        this.entry!.entity_id,
        { disabled_by: null }
      );
      fireEvent(this, "entity-entry-updated", result.entity_entry);
      if (result.require_restart) {
        showAlertDialog(this, {
          text: this._i18n.localize(
            "ui.dialogs.entity_registry.editor.enabled_restart_confirm"
          ),
        });
      }
      if (result.reload_delay) {
        showAlertDialog(this, {
          text: this._i18n.localize(
            "ui.dialogs.entity_registry.editor.enabled_delay_confirm",
            { delay: result.reload_delay }
          ),
        });
      }
    } catch (err: any) {
      this._error = err.message;
    } finally {
      this._enabling = false;
    }
  }

  static styles = css`
    :host {
      display: flex;
      flex: 1;
    }

    .container {
      display: flex;
      flex: 1;
      min-height: 400px;
    }

    /* The bottom sheet has a fixed height, which is lower on a phone in landscape */
    .container.bottom-sheet {
      min-height: 0;
    }

    ha-empty-state {
      flex: 1;
      height: auto;
    }

    hac-card {
      width: 100%;
      --hac-card-content-padding: var(--ha-space-3) var(--ha-space-4);
    }

    dl {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
      margin: 0;
      text-align: start;
    }

    dl > div {
      display: flex;
      gap: var(--ha-space-4);
      justify-content: space-between;
    }

    dl > div.stacked {
      flex-direction: column;
      gap: 0;
    }

    .stacked dd {
      text-align: start;
    }

    dt {
      flex: none;
      color: var(--secondary-text-color);
    }

    dd {
      margin: 0;
      text-align: end;
      overflow-wrap: anywhere;
    }

    ha-alert {
      display: block;
      text-align: start;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-unavailable": HaMoreInfoUnavailable;
  }
}
