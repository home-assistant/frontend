import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDeviceName } from "../../../common/entity/compute_device_name";
import { computeEntityEntryName } from "../../../common/entity/compute_entity_name_display";
import { getEntityEntryContext } from "../../../common/entity/context/get_entity_context";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import type { ConfigEntry } from "../../../data/config_entries";
import {
  deleteConfigEntry,
  getConfigEntry,
} from "../../../data/config_entries";
import {
  apiContext,
  internationalizationContext,
  registriesContext,
} from "../../../data/context";
import {
  dirtyStateContext,
  type DirtyStateContext,
} from "../../../data/context/dirty-state";
import { updateDeviceRegistryEntry } from "../../../data/device/device_registry";
import type { ExtEntityRegistryEntry } from "../../../data/entity/entity_registry";
import {
  removeEntityRegistryEntry,
  updateEntityRegistryEntry,
} from "../../../data/entity/entity_registry";
import { fetchIntegrationManifest } from "../../../data/integration";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../../resources/styles";
import { showDeviceRegistryDetailDialog } from "../devices/device-registry-detail/show-dialog-device-registry-detail";
import "./entity-registry-settings-editor";
import type { EntityRegistrySettingsEditor } from "./entity-registry-settings-editor";
import { getDeleteConfirmationText } from "./get-delete-confirmation-text";

@customElement("entity-registry-settings")
export class EntityRegistrySettings extends LitElement {
  @property({ type: Object }) public entry!: ExtEntityRegistryEntry;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consumeEntityState({ entityIdPath: ["entry", "entity_id"] })
  private _stateObj?: HassEntityState | null;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: dirtyStateContext, subscribe: true })
  @state()
  private _dirtyState?: DirtyStateContext;

  @state() private _helperConfigEntry?: ConfigEntry;

  @state() private _error?: string;

  @state() private _submitting?: boolean;

  @query("entity-registry-settings-editor")
  private _registryEditor?: EntityRegistrySettingsEditor;

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (changedProps.has("entry")) {
      this._fetchHelperConfigEntry();
    }
  }

  private async _fetchHelperConfigEntry() {
    this._helperConfigEntry = undefined;
    if (!this.entry?.config_entry_id) {
      return;
    }
    try {
      const configEntry = (
        await getConfigEntry(this._api.callWS, this.entry.config_entry_id)
      ).config_entry;
      const manifest = await fetchIntegrationManifest(
        this._api,
        configEntry.domain
      );
      if (manifest.integration_type === "helper") {
        this._helperConfigEntry = configEntry;
      }
      // eslint-disable-next-line no-empty
    } catch (_err) {}
  }

  protected render() {
    const stateObj = this._stateObj;

    const device = this.entry.device_id
      ? this._registries.devices?.[this.entry.device_id]
      : undefined;

    return html`
      ${
        !stateObj
          ? html`
              <ha-alert alert-type="warning">
                ${
                  device?.disabled_by
                    ? html`${this._i18n.localize(
                          "ui.dialogs.entity_registry.editor.device_disabled"
                        )}<ha-button
                          size="s"
                          variant="warning"
                          @click=${this._openDeviceSettings}
                          slot="action"
                        >
                          ${this._i18n.localize(
                            "ui.dialogs.entity_registry.editor.open_device_settings"
                          )}
                        </ha-button>`
                    : this.entry.disabled_by
                      ? html`${this._i18n.localize(
                          "ui.dialogs.entity_registry.editor.entity_disabled"
                        )}${
                          ["user", "integration"].includes(
                            this.entry.disabled_by!
                          )
                            ? html`<ha-button
                                size="s"
                                variant="warning"
                                slot="action"
                                @click=${this._enableEntry}
                              >
                                ${this._i18n.localize(
                                  "ui.dialogs.entity_registry.editor.enable_entity"
                                )}</ha-button
                              >`
                            : ""
                        }`
                      : this._i18n.localize(
                          "ui.dialogs.entity_registry.editor.unavailable"
                        )
                }
              </ha-alert>
            `
          : ""
      }
      ${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : ""
      }
      <div class="form container">
        <entity-registry-settings-editor
          .entry=${this.entry}
          .helperConfigEntry=${this._helperConfigEntry}
          .disabled=${!!this._submitting}
        ></entity-registry-settings-editor>
      </div>
      <div class="buttons">
        <ha-button
          variant="danger"
          appearance="plain"
          @click=${this._confirmDeleteEntry}
          .disabled=${
            this._submitting ||
            (!this._helperConfigEntry && !stateObj?.attributes.restored)
          }
        >
          ${this._i18n.localize("ui.dialogs.entity_registry.editor.delete")}
        </ha-button>
        <ha-button
          @click=${this._updateEntry}
          .disabled=${!this._dirtyState?.isDirty || !!this._submitting}
          .loading=${!!this._submitting}
        >
          ${this._i18n.localize("ui.dialogs.entity_registry.editor.update")}
        </ha-button>
      </div>
    `;
  }

  private _openDeviceSettings() {
    const device = this._registries.devices[this.entry.device_id!];

    showDeviceRegistryDetailDialog(this, {
      device: device,
      updateEntry: async (updates) => {
        await updateDeviceRegistryEntry(this._api.callWS, device.id, updates);
      },
    });
  }

  private async _enableEntry() {
    this._error = undefined;
    this._submitting = true;
    try {
      const result = await updateEntityRegistryEntry(
        this._api.callWS,
        this.entry.entity_id,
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
      this._submitting = false;
    }
  }

  private async _updateEntry(): Promise<void> {
    this._submitting = true;
    this._error = undefined;
    try {
      const result = await this._registryEditor!.updateEntry();
      if (!result) {
        return;
      }
      this._dirtyState?.markClean();
      if (result.close) {
        fireEvent(this, "close-dialog");
      }
    } catch (err: any) {
      this._error = err.message || "Unknown error";
    } finally {
      this._submitting = false;
    }
  }

  private async _confirmDeleteEntry(): Promise<void> {
    let name = computeEntityEntryName(this.entry);
    if (!name) {
      const { device } = getEntityEntryContext(
        this.entry,
        this._registries.entities,
        this._registries.devices,
        this._registries.areas,
        this._registries.floors
      );
      if (device) {
        name = computeDeviceName(device);
      }
    }

    const confirmationText = await getDeleteConfirmationText(
      this._api,
      this._i18n.localize,
      this._i18n.locale,
      this.entry,
      name
    );

    if (
      !(await showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.dialogs.entity_registry.editor.confirm_delete_title"
        ),
        text: confirmationText,
        confirmText: this._i18n.localize("ui.common.delete"),
        dismissText: this._i18n.localize("ui.common.cancel"),
        destructive: true,
      }))
    ) {
      return;
    }

    this._submitting = true;

    try {
      if (this._helperConfigEntry) {
        await deleteConfigEntry(this._api, this._helperConfigEntry.entry_id);
      } else {
        await removeEntityRegistryEntry(this._api.callWS, this.entry.entity_id);
      }
      fireEvent(this, "close-dialog");
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
        }
        .container {
          padding: var(--ha-space-2) var(--ha-space-6) var(--ha-space-5)
            var(--ha-space-6);
        }
        .buttons {
          box-sizing: border-box;
          display: flex;
          padding: var(--ha-space-4);
          justify-content: space-between;
          padding-bottom: max(var(--safe-area-inset-bottom), var(--ha-space-4));
          background-color: var(--mdc-theme-surface, #fff);
          border-top: 1px solid var(--divider-color);
          position: sticky;
          bottom: 0px;
        }
        ha-alert ha-button {
          width: max-content;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "entity-registry-settings": EntityRegistrySettings;
  }
  interface HASSDomEvents {
    "entity-entry-updated": ExtEntityRegistryEntry;
  }
}
