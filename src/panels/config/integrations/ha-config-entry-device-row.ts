import {
  mdiDelete,
  mdiDevices,
  mdiDotsVertical,
  mdiPencil,
  mdiShapeOutline,
  mdiStopCircleOutline,
  mdiTransitConnectionVariant,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import {
  stopKeydownEnterSpacePropagation,
  stopPropagation,
} from "../../../common/dom/stop_propagation";
import { consume } from "../../../common/decorators/consume";
import { computeDeviceNameDisplay } from "../../../common/entity/compute_device_name";
import { getDeviceArea } from "../../../common/entity/context/get_device_context";
import { navigate } from "../../../common/navigate";
import { computeRTL } from "../../../common/util/compute_rtl";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-tree-indicator";
import { bidiIsolate } from "../../../common/bidi";
import "../../../components/item/ha-list-item-button";
import {
  disableConfigEntry,
  type ConfigEntry,
  type DisableConfigEntryResult,
} from "../../../data/config_entries";
import {
  apiContext,
  areasContext,
  devicesContext,
  internationalizationContext,
} from "../../../data/context";
import {
  removeDeviceFromRegistry,
  updateDeviceRegistryEntry,
  type DeviceRegistryEntry,
} from "../../../data/device/device_registry";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import { haStyle } from "../../../resources/styles";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../lovelace/custom-card-helpers";
import { showDeviceRegistryDetailDialog } from "../devices/device-registry-detail/show-dialog-device-registry-detail";

@customElement("ha-config-entry-device-row")
class HaConfigEntryDeviceRow extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public entry!: ConfigEntry;

  @property({ attribute: false }) public device!: DeviceRegistryEntry;

  @property({ attribute: false }) public entities!: EntityRegistryEntry[];

  // Rendered indented under its parent device.
  @property({ type: Boolean, reflect: true, attribute: "is-child" })
  public isChild = false;

  // The last child of its parent, so the tree connector draws its end.
  @property({ attribute: false }) public isLastChild = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected render() {
    const device = this.device;

    const entities = this._getEntities();

    const area = getDeviceArea(device, this._areas, this._devices);

    const rtl = computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );

    const supportingText = [
      area ? html`<span class="area">${area.name}</span>` : undefined,
      device.model ||
        device.model_id ||
        device.sw_version ||
        device.manufacturer,
      entities.length
        ? bidiIsolate(
            this._i18n.localize(
              "ui.panel.config.integrations.config_entry.entities",
              { count: entities.length }
            )
          )
        : undefined,
    ].filter(Boolean);

    return html`<ha-list-item-button
      @click=${this._handleNavigateToDevice}
      class=${classMap({ disabled: Boolean(device.disabled_by) })}
    >
      ${
        this.isChild
          ? html`<ha-tree-indicator
              style=${styleMap({
                position: "absolute",
                // Span the full row height so consecutive children form one
                // continuous line; the elbow sits at the vertical centre.
                top: "0",
                // Align the connector under the parent device icon; the leading
                // space (and thus the icon column) is smaller in narrow mode.
                left: rtl ? undefined : this.narrow ? "4px" : "44px",
                right: rtl ? (this.narrow ? "4px" : "44px") : undefined,
                transform: rtl ? "scaleX(-1)" : "",
              })}
              .end=${this.isLastChild}
              slot="start"
            ></ha-tree-indicator>`
          : nothing
      }
      <ha-svg-icon
        .path=${
          device.entry_type === "service"
            ? mdiTransitConnectionVariant
            : mdiDevices
        }
        slot="start"
      ></ha-svg-icon>
      <div slot="headline">
        ${computeDeviceNameDisplay(device, this._i18n.localize)}
      </div>
      <span slot="supporting-text"
        >${supportingText.map(
          (part, index) => html`${index ? " • " : nothing}${part}`
        )}</span
      >
      ${!this.narrow ? html`<ha-icon-next slot="end"></ha-icon-next>` : nothing}
      <div class="vertical-divider" slot="end"></div>
      ${
        !this.narrow
          ? html`<ha-icon-button
              slot="end"
              @click=${this._handleEditDeviceButton}
              @keydown=${stopKeydownEnterSpacePropagation}
              .path=${mdiPencil}
              .label=${this._i18n.localize(
                "ui.panel.config.integrations.config_entry.device.edit"
              )}
            ></ha-icon-button>`
          : nothing
      }

      <ha-dropdown
        slot="end"
        @click=${stopPropagation}
        @keydown=${stopKeydownEnterSpacePropagation}
        @wa-select=${this._handleMenuAction}
      >
        <ha-icon-button
          slot="trigger"
          .label=${this._i18n.localize("ui.common.menu")}
          .path=${mdiDotsVertical}
        ></ha-icon-button>
        ${
          this.narrow
            ? html`<ha-dropdown-item value="edit">
                <ha-svg-icon .path=${mdiPencil} slot="icon"></ha-svg-icon>
                ${this._i18n.localize(
                  "ui.panel.config.integrations.config_entry.device.edit"
                )}
              </ha-dropdown-item>`
            : nothing
        }
        ${
          entities.length
            ? html`
                <ha-dropdown-item value="entities">
                  <ha-svg-icon
                    .path=${mdiShapeOutline}
                    slot="icon"
                  ></ha-svg-icon>
                  ${this._i18n.localize(
                    `ui.panel.config.integrations.config_entry.entities`,
                    { count: entities.length }
                  )}
                  <ha-icon-next slot="details"></ha-icon-next>
                </ha-dropdown-item>
              `
            : nothing
        }
        <ha-dropdown-item
          .variant=${device.disabled_by !== "user" ? "danger" : "default"}
          value="disable"
          .disabled=${device.disabled_by !== "user" && !!device.disabled_by}
        >
          <ha-svg-icon .path=${mdiStopCircleOutline} slot="icon"></ha-svg-icon>

          ${
            device.disabled_by && device.disabled_by !== "user"
              ? this._i18n.localize(
                  "ui.dialogs.device-registry-detail.enabled_cause",
                  {
                    type: this._i18n.localize(
                      `ui.dialogs.device-registry-detail.type.${
                        device.entry_type || "device"
                      }`
                    ),
                    cause: this._i18n.localize(
                      `config_entry.disabled_by.${device.disabled_by}`
                    ),
                  }
                )
              : device.disabled_by
                ? this._i18n.localize(
                    "ui.panel.config.integrations.config_entry.device.enable"
                  )
                : this._i18n.localize(
                    "ui.panel.config.integrations.config_entry.device.disable"
                  )
          }
        </ha-dropdown-item>
        ${
          this.entry.supports_remove_device
            ? html`<ha-dropdown-item variant="danger" value="delete">
                <ha-svg-icon .path=${mdiDelete} slot="icon"></ha-svg-icon>
                ${this._i18n.localize(
                  "ui.panel.config.integrations.config_entry.device.delete"
                )}
              </ha-dropdown-item>`
            : nothing
        }
      </ha-dropdown>
    </ha-list-item-button>`;
  }

  private _getEntities = (): EntityRegistryEntry[] =>
    this.entities?.filter((entity) => entity.device_id === this.device.id);

  private _handleMenuAction = (ev: CustomEvent) => {
    ev.stopPropagation();
    const value = ev.detail.item.value;
    switch (value) {
      case "edit":
        this._handleEditDevice();
        return;
      case "entities":
        this._handleNavigateToEntities();
        return;
      case "disable":
        this._doDisableDevice();
        return;
      case "delete":
        this._handleDeleteDevice();
    }
  };

  private _handleEditDeviceButton(ev: MouseEvent) {
    ev.stopPropagation(); // Prevent triggering the click handler on the list item
    this._handleEditDevice();
  }

  private _handleEditDevice = () => {
    showDeviceRegistryDetailDialog(this, {
      device: this.device,
      updateEntry: async (updates) => {
        await updateDeviceRegistryEntry(
          this._api.callWS,
          this.device.id,
          updates
        );
      },
    });
  };

  private _handleNavigateToEntities = () => {
    navigate(`/config/entities?historyBack=1&device=${this.device.id}`);
  };

  private _doDisableDevice = async () => {
    const disable = this.device.disabled_by === null;

    if (disable) {
      if (
        !Object.values(this._devices).some(
          (dvc) =>
            dvc.id !== this.device.id &&
            dvc.config_entries.includes(this.entry.entry_id)
        )
      ) {
        const config_entry = this.entry;
        if (config_entry && !config_entry.disabled_by) {
          const confirm = await showConfirmationDialog(this, {
            title: this._i18n.localize(
              "ui.panel.config.devices.confirm_disable_config_entry_title"
            ),
            text: this._i18n.localize(
              "ui.panel.config.devices.confirm_disable_config_entry_message",
              { name: config_entry.title }
            ),
            destructive: true,
            confirmText: this._i18n.localize("ui.common.yes"),
            dismissText: this._i18n.localize("ui.common.no"),
          });

          if (!confirm) {
            return;
          }

          let result: DisableConfigEntryResult;
          try {
            result = await disableConfigEntry(
              this._api.callWS,
              this.entry.entry_id
            );
          } catch (err: any) {
            showAlertDialog(this, {
              title: this._i18n.localize(
                "ui.panel.config.integrations.config_entry.disable_error"
              ),
              text: err.message,
            });
            return;
          }
          if (result.require_restart) {
            showAlertDialog(this, {
              text: this._i18n.localize(
                "ui.panel.config.integrations.config_entry.disable_restart_confirm"
              ),
            });
          }
          return;
        }
      }
    }

    if (disable) {
      const confirm = await showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.device.confirm_disable_title"
        ),
        text: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.device.confirm_disable_message",
          {
            name: computeDeviceNameDisplay(this.device, this._i18n.localize),
          }
        ),
        destructive: true,
        confirmText: this._i18n.localize("ui.common.yes"),
        dismissText: this._i18n.localize("ui.common.no"),
      });

      if (!confirm) {
        return;
      }
    }

    await updateDeviceRegistryEntry(this._api.callWS, this.device.id, {
      disabled_by: disable ? "user" : null,
    });
  };

  private _handleDeleteDevice = async () => {
    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.devices.confirm_delete_title"
      ),
      text: this._i18n.localize("ui.panel.config.devices.confirm_delete"),
      confirmText: this._i18n.localize("ui.common.remove"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      await removeDeviceFromRegistry(this._api.callWS, this.device.id);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize("ui.panel.config.devices.error_delete"),
        text: err.message,
      });
    }
  };

  private _handleNavigateToDevice() {
    navigate(`/config/devices/device/${this.device.id}`);
  }

  static styles = [
    haStyle,
    css`
      ha-list-item-button {
        border-top: 1px solid var(--divider-color);
        --ha-row-item-padding-inline: 56px 16px;
      }
      ha-icon-button,
      ha-list-item-button > ha-icon-next,
      ha-list-item-button > ha-svg-icon {
        color: var(--ha-color-fill-neutral-loud-resting);
      }
      :host([is-child]) ha-list-item-button {
        --ha-row-item-padding-inline: 88px 16px;
      }
      .disabled {
        opacity: 0.5;
      }
      .area {
        color: var(--primary-text-color);
      }
      :host([narrow]) ha-list-item-button {
        --ha-row-item-padding-inline: 16px;
      }
      :host([narrow][is-child]) ha-list-item-button {
        --ha-row-item-padding-inline: 48px 16px;
      }
      ha-tree-indicator {
        width: 48px;
        height: 100%;
      }
      .vertical-divider {
        height: 100%;
        width: 1px;
        background: var(--divider-color);
      }
      ha-list-item-button::part(end) {
        align-self: stretch;
        gap: var(--ha-space-4);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-entry-device-row": HaConfigEntryDeviceRow;
  }
}
