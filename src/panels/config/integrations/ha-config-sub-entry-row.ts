import {
  mdiChevronDown,
  mdiCogOutline,
  mdiDelete,
  mdiDevices,
  mdiDotsVertical,
  mdiHandExtendedOutline,
  mdiRenameBox,
  mdiShapeOutline,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/item/ha-list-item-base";
import "../../../components/list/ha-list-base";
import type { ConfigEntry } from "../../../data/config_entries";
import { deleteSubEntry, updateSubEntry } from "../../../data/config_entries";
import { apiContext } from "../../../data/context";
import { groupDevicesByParent } from "../../../data/device/device_registry";
import type { DiagnosticInfo } from "../../../data/diagnostics";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import type { IntegrationManifest } from "../../../data/integration";
import { showSubConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-sub-config-flow";
import {
  showConfirmationDialog,
  showPromptDialog,
} from "../../lovelace/custom-card-helpers";
import "./ha-config-entry-device-row";
import type { SubEntryData } from "./ha-config-integration-page";

@customElement("ha-config-sub-entry-row")
class HaConfigSubEntryRow extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public manifest?: IntegrationManifest;

  @property({ attribute: false }) public diagnosticHandler?: DiagnosticInfo;

  @property({ attribute: false }) public entities!: EntityRegistryEntry[];

  @property({ attribute: false }) public entry!: ConfigEntry;

  @property({ attribute: false }) public data!: SubEntryData;

  @state() private _expanded = true;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected render() {
    const subEntry = this.data.subEntry;
    const configEntry = this.entry;

    const devices = this.data.devices;
    const services = this.data.services;
    const entities = this._getEntities();

    return html`<div class="sub-entry-card">
      <ha-list-item-base
        class="sub-entry"
        data-entry-id=${configEntry.entry_id}
        .configEntry=${configEntry}
        .subEntry=${subEntry}
      >
        ${
          devices.length || services.length
            ? html`<ha-icon-button
                class="expand-button ${classMap({ expanded: this._expanded })}"
                .path=${mdiChevronDown}
                .label=${this._localize(
                  this._expanded ? "ui.common.collapse" : "ui.common.expand"
                )}
                slot="start"
                @click=${this._toggleExpand}
              ></ha-icon-button>`
            : nothing
        }
        <span slot="headline">${subEntry.title}</span>
        <span slot="supporting-text"
          >${this._localize(
            `component.${configEntry.domain}.config_subentries.${subEntry.subentry_type}.entry_type`
          )}</span
        >
        ${
          configEntry.supported_subentry_types[subEntry.subentry_type]
            ?.supports_reconfigure
            ? html`
                <ha-icon-button
                  slot="end"
                  @click=${this._handleReconfigureSub}
                  .path=${mdiCogOutline}
                  .label=${
                    this._localize(
                      `component.${configEntry.domain}.config_subentries.${subEntry.subentry_type}.initiate_flow.reconfigure`
                    ) ||
                    this._localize(
                      "ui.panel.config.integrations.config_entry.configure"
                    )
                  }
                >
                </ha-icon-button>
              `
            : nothing
        }
        <ha-dropdown slot="end" @wa-select=${this._handleMenuAction}>
          <ha-icon-button
            slot="trigger"
            .label=${this._localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          ${
            devices.length || services.length
              ? html`
                  <a
                    href=${
                      devices.length === 1
                        ? `/config/devices/device/${devices[0].id}`
                        : `/config/devices/dashboard?historyBack=1&config_entry=${configEntry.entry_id}&sub_entry=${subEntry.subentry_id}&status=disabled`
                    }
                  >
                    <ha-dropdown-item value="devices">
                      <ha-svg-icon
                        .path=${mdiDevices}
                        slot="icon"
                      ></ha-svg-icon>
                      ${this._localize(
                        `ui.panel.config.integrations.config_entry.devices`,
                        { count: devices.length }
                      )}
                      <ha-icon-next slot="details"></ha-icon-next>
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          ${
            services.length
              ? html`
                  <a
                    href=${
                      services.length === 1
                        ? `/config/devices/device/${services[0].id}`
                        : `/config/devices/dashboard?historyBack=1&config_entry=${configEntry.entry_id}&sub_entry=${subEntry.subentry_id}&status=disabled`
                    }
                  >
                    <ha-dropdown-item value="services">
                      <ha-svg-icon
                        .path=${mdiHandExtendedOutline}
                        slot="icon"
                      ></ha-svg-icon>
                      ${this._localize(
                        `ui.panel.config.integrations.config_entry.services`,
                        { count: services.length }
                      )}
                      <ha-icon-next slot="details"></ha-icon-next>
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          ${
            entities.length
              ? html`
                  <a
                    href=${`/config/entities?historyBack=1&config_entry=${configEntry.entry_id}&sub_entry=${subEntry.subentry_id}`}
                  >
                    <ha-dropdown-item value="entities">
                      <ha-svg-icon
                        .path=${mdiShapeOutline}
                        slot="icon"
                      ></ha-svg-icon>
                      ${this._localize(
                        `ui.panel.config.integrations.config_entry.entities`,
                        { count: entities.length }
                      )}
                      <ha-icon-next slot="details"></ha-icon-next>
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          <ha-dropdown-item value="rename">
            <ha-svg-icon slot="icon" .path=${mdiRenameBox}></ha-svg-icon>
            ${this._localize(
              "ui.panel.config.integrations.config_entry.rename"
            )}
          </ha-dropdown-item>
          <ha-dropdown-item variant="danger" value="delete">
            <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
            ${this._localize(
              "ui.panel.config.integrations.config_entry.delete"
            )}
          </ha-dropdown-item>
        </ha-dropdown>
      </ha-list-item-base>
      ${
        this._expanded
          ? html`
              ${groupDevicesByParent(devices).map(
                ({ device, isChild, isLastChild }) =>
                  html`<ha-config-entry-device-row
                    .narrow=${this.narrow}
                    .entry=${this.entry}
                    .device=${device}
                    .entities=${this.entities}
                    .isChild=${isChild}
                    .isLastChild=${isLastChild}
                  ></ha-config-entry-device-row>`
              )}
              ${services.map(
                (service) =>
                  html`<ha-config-entry-device-row
                    .narrow=${this.narrow}
                    .entry=${this.entry}
                    .device=${service}
                    .entities=${this.entities}
                  ></ha-config-entry-device-row>`
              )}
            `
          : nothing
      }
    </div>`;
  }

  private _toggleExpand() {
    this._expanded = !this._expanded;
  }

  private _getEntities = (): EntityRegistryEntry[] =>
    this.entities.filter(
      (entity) => entity.config_subentry_id === this.data.subEntry.subentry_id
    );

  private async _handleReconfigureSub(): Promise<void> {
    showSubConfigFlowDialog(
      this,
      this.entry,
      this.data.subEntry.subentry_type,
      {
        startFlowHandler: this.entry.entry_id,
        subEntryId: this.data.subEntry.subentry_id,
      }
    );
  }

  private _handleMenuAction = (ev: CustomEvent) => {
    const value = ev.detail.item.value;
    switch (value) {
      case "rename":
        this._handleRenameSub();
        break;
      case "delete":
        this._handleDeleteSub();
        break;
      // devices, services, entities are handled by href navigation
    }
  };

  private _handleRenameSub = async (): Promise<void> => {
    const newName = await showPromptDialog(this, {
      title: this._localize("ui.common.rename"),
      defaultValue: this.data.subEntry.title,
      inputLabel: this._localize(
        "ui.panel.config.integrations.rename_input_label"
      ),
    });
    if (newName === null) {
      return;
    }
    await updateSubEntry(
      this._api.callWS,
      this.entry.entry_id,
      this.data.subEntry.subentry_id,
      { title: newName }
    );
  };

  private _handleDeleteSub = async (): Promise<void> => {
    const confirmed = await showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.integrations.config_entry.delete_confirm_title",
        { title: this.data.subEntry.title }
      ),
      text: this._localize(
        "ui.panel.config.integrations.config_entry.delete_confirm_text"
      ),
      confirmText: this._localize("ui.common.delete"),
      dismissText: this._localize("ui.common.cancel"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }
    await deleteSubEntry(
      this._api.callWS,
      this.entry.entry_id,
      this.data.subEntry.subentry_id
    );
  };

  static styles = css`
    .expand-button {
      margin: 0 -12px;
      transition: transform 150ms cubic-bezier(0.4, 0, 0.2, 1);
    }
    .expand-button.expanded {
      transform: rotate(180deg);
    }
    .sub-entry-card {
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
      margin: 16px;
      margin-top: 0;
    }
    ha-icon-button {
      color: var(--ha-color-fill-neutral-loud-resting);
    }
    ha-list-item-base.has-subentries {
      border-bottom: 1px solid var(--divider-color);
    }
    ha-dropdown a {
      text-decoration: none;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-sub-entry-row": HaConfigSubEntryRow;
  }
}
