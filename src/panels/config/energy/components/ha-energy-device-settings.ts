import {
  mdiAlertCircle,
  mdiDelete,
  mdiDragHorizontalVariant,
  mdiPlus,
} from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { customElement, property, state } from "lit/decorators";
import type { ContextType } from "@lit/context";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import "../../../../components/automation/ha-automation-row";
import "../../../../components/ha-card";
import "../../../../components/ha-button";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-sortable";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tooltip";
import type {
  DeviceConsumptionEnergyPreference,
  EnergyPreferences,
  EnergyPreferencesValidation,
  EnergyResourceType,
  EnergyValidationIssue,
} from "../../../../data/energy";
import {
  computeEnergyDeviceLabels,
  computeEnergyStatisticArea,
  getResourceUnitClass,
  saveEnergyPreferences,
} from "../../../../data/energy";
import {
  ENERGY_RESOURCE_MAP,
  getResourceDevices,
  setResourceDevices,
} from "../../../../data/energy-resources";
import type { StatisticsMetaData } from "../../../../data/recorder";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import {
  apiContext,
  configContext,
  connectionContext,
  formattersContext,
  registriesContext,
  statesContext,
  uiContext,
} from "../../../../data/context";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../../types";
import { documentationUrlForVersion } from "../../../../util/documentation-url";
import { showEnergySettingsDialog } from "../dialogs/show-dialogs-energy";
import type { EnergyEditorConfig } from "../editors/energy-editor";
import { deviceTranslationPrefix } from "../editors/energy-editor";
import "../ha-energy-editor-page";
import type { EnergyEditorPageConfig } from "../ha-energy-editor-page";
import "./ha-energy-validation-result";
import { energyCardStyles } from "./styles";

@customElement("ha-energy-device-settings")
export class EnergyDeviceSettings extends LitElement {
  @property({ attribute: false }) public resource!: EnergyResourceType;

  @property({ attribute: false })
  public preferences!: EnergyPreferences;

  @property({ attribute: false })
  public statsMetadata?: Record<string, StatisticsMetaData>;

  @property({ attribute: false })
  public validationResult?: EnergyPreferencesValidation;

  /** Path of the list page, editors open on pages under it instead of dialogs */
  @property({ attribute: false }) public listPath?: string;

  /** Shows the editor page of the item with this key, or `new` to add one */
  @property({ attribute: false }) public editKey?: string;

  @property({ type: Boolean }) public narrow = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  private _getDevices = memoizeOne(getResourceDevices);

  private get _devices(): DeviceConsumptionEnergyPreference[] {
    return this._getDevices(this.preferences, this.resource);
  }

  private get _icon(): string {
    const definition = ENERGY_RESOURCE_MAP[this.resource];
    return definition.deviceIcon ?? definition.icon;
  }

  // Issues of the devices of the resource, in the order of the devices
  private _validation(): EnergyValidationIssue[][] | undefined {
    const issues = this.validationResult?.devices;
    if (!issues) {
      return undefined;
    }
    return this.preferences.devices.flatMap((device, index) =>
      device.resource === this.resource ? [issues[index] ?? []] : []
    );
  }

  private _withDevices(
    devices: DeviceConsumptionEnergyPreference[]
  ): EnergyPreferences {
    return setResourceDevices(this.preferences, this.resource, devices);
  }

  private _t(key: string): string {
    return this._localize(
      `ui.panel.config.energy.${deviceTranslationPrefix(this.resource)}.${key}` as LocalizeKeys
    );
  }

  protected render(): TemplateResult {
    if (this.listPath && this.editKey !== undefined) {
      return html`<ha-energy-editor-page
        .narrow=${this.narrow}
        .backPath=${this.listPath}
        .config=${this._editorPage(this.editKey, this.resource)}
      ></ha-energy-editor-page>`;
    }

    const devices = this._devices;
    const validation = this._validation();

    return html`
      <ha-card>
        <h1 class="card-header">
          <ha-svg-icon .path=${this._icon}></ha-svg-icon>
          ${this._t("title")}
        </h1>

        <div class="card-content">
          <p>
            ${this._t("sub")}
            <a
              target="_blank"
              rel="noopener noreferrer"
              href=${documentationUrlForVersion(
                this._haVersion ?? "",
                ENERGY_RESOURCE_MAP[this.resource].deviceDocsPath
              )}
              >${this._t("learn_more")}</a
            >
          </p>
          ${validation?.map(
            (result) => html`
              <ha-energy-validation-result
                .issues=${result}
              ></ha-energy-validation-result>
            `
          )}
          ${
            devices.length > 0
              ? html`
                  <ha-sortable
                    handle-selector=".handle"
                    @item-moved=${this._itemMoved}
                  >
                    <div class="items">
                      ${repeat(
                        devices,
                        (device) => device.stat_consumption,
                        (device, index) =>
                          this._renderDevice(device, index, validation?.[index])
                      )}
                    </div>
                  </ha-sortable>
                `
              : nothing
          }
          <ha-button
            .href=${this._editorHref()}
            @click=${this.listPath ? nothing : this._addDevice}
            appearance="filled"
            size="s"
          >
            <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
            ${this._t("add_device")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _renderDevice(
    device: DeviceConsumptionEnergyPreference,
    index: number,
    issues: EnergyValidationIssue[] | undefined
  ) {
    const entityState = this._states[device.stat_consumption];
    const areaName = computeEnergyStatisticArea(
      this._registries,
      device.stat_consumption
    );
    return html`
      <ha-card outlined>
        <ha-automation-row
          .device=${device}
          .href=${this._editorHref(device)}
          @click=${this.listPath ? nothing : this._editDevice}
        >
          ${
            entityState?.attributes.icon
              ? html`<ha-icon
                  slot="leading-icon"
                  .icon=${entityState.attributes.icon}
                ></ha-icon>`
              : html`<ha-svg-icon
                  slot="leading-icon"
                  .path=${this._icon}
                ></ha-svg-icon>`
          }
          <div slot="header" class="row-header">
            <span class="label">${this._deviceName(device)}</span>
            ${
              areaName
                ? html`<span class="label secondary">${areaName}</span>`
                : nothing
            }
          </div>
          ${this._renderIssueIndicator(issues, index)}
          <ha-icon-button
            slot="icons"
            .label=${this._localize("ui.common.delete")}
            .path=${mdiDelete}
            .device=${device}
            @click=${this._deleteDeviceClicked}
            @keydown=${stopPropagation}
          ></ha-icon-button>
          <div class="handle" slot="icons" @click=${stopPropagation}>
            <ha-svg-icon .path=${mdiDragHorizontalVariant}></ha-svg-icon>
          </div>
        </ha-automation-row>
      </ha-card>
    `;
  }

  private _deviceLabels = memoizeOne(computeEnergyDeviceLabels);

  private _deviceName(device: DeviceConsumptionEnergyPreference) {
    return this._deviceLabels(
      this._states,
      this._formatEntityName,
      this._devices,
      this.statsMetadata
    )[device.stat_consumption];
  }

  private _renderIssueIndicator(
    issues: EnergyValidationIssue[] | undefined,
    index: number
  ) {
    if (!issues?.length) {
      return nothing;
    }
    const titles = issues.map(
      (issue) =>
        this._localize(`component.energy.issues.${issue.type}.title`) ||
        issue.type
    );
    const label = titles.join("\n");
    const id = `issue-icon-${index}`;
    return html`
      <ha-svg-icon
        id=${id}
        slot="icons"
        class="issue-icon"
        .path=${mdiAlertCircle}
        aria-label=${label}
      ></ha-svg-icon>
      <ha-tooltip slot="icons" .for=${id} placement="top">${label}</ha-tooltip>
    `;
  }

  private _itemMoved(ev: CustomEvent): void {
    ev.stopPropagation();
    const { oldIndex, newIndex } = ev.detail;
    const devices = this._devices.concat();
    const device = devices.splice(oldIndex, 1)[0];
    devices.splice(newIndex, 0, device);

    const newPrefs = this._withDevices(devices);
    fireEvent(this, "value-changed", { value: newPrefs });
    this._savePreferences(newPrefs);
  }

  private _addDevice() {
    this._openEditor();
  }

  private _editDevice(ev) {
    this._openEditor(ev.currentTarget.device);
  }

  private _openEditor(device?: DeviceConsumptionEnergyPreference) {
    showEnergySettingsDialog(this, {
      editor: this._editorConfig(this.preferences, device),
    });
  }

  private _editorHref(device?: DeviceConsumptionEnergyPreference) {
    return this.listPath
      ? `${this.listPath}/device/${device ? encodeURIComponent(device.stat_consumption) : "new"}`
      : undefined;
  }

  private _editorConfig(
    preferences: EnergyPreferences,
    device?: DeviceConsumptionEnergyPreference
  ): EnergyEditorConfig {
    return {
      kind: "device",
      params: {
        resource: this.resource,
        allowedUnitClass: getResourceUnitClass(
          this.resource,
          preferences,
          this.statsMetadata,
          { statId: device?.stat_consumption, from: "device" }
        ),
        statsMetadata: this.statsMetadata,
        device: device ? { ...device } : undefined,
        device_consumptions: getResourceDevices(preferences, this.resource),
        saveCallback: (newDevice: DeviceConsumptionEnergyPreference) =>
          this._saveDevice(newDevice, device),
      },
    };
  }

  private _deviceIndex(device: DeviceConsumptionEnergyPreference) {
    const devices = this._devices;
    const index = devices.indexOf(device);
    if (index !== -1) {
      return index;
    }
    // Saving replaces the preferences, after which only the statistic matches
    return devices.findIndex(
      (d) => d.stat_consumption === device.stat_consumption
    );
  }

  // Kept per item: a save replaces the preferences right before the page leaves
  private _editorPage = memoizeOne(
    (
      key: string,
      resource: EnergyResourceType
    ): EnergyEditorPageConfig | undefined => {
      if (key === "new") {
        return this._pageConfig(this._editorConfig(this.preferences));
      }
      const device = getResourceDevices(this.preferences, resource).find(
        (item) => item.stat_consumption === key
      );
      return (
        device &&
        this._pageConfig(this._editorConfig(this.preferences, device), device)
      );
    }
  );

  private _pageConfig(
    editor: EnergyEditorConfig,
    device?: DeviceConsumptionEnergyPreference
  ): EnergyEditorPageConfig {
    if (!device) {
      return {
        editor,
        title: this._t("add_device"),
      };
    }
    return {
      editor,
      title: this._deviceName(device),
      delete: {
        label: this._localize("ui.common.delete"),
        action: () => this._deleteDevice(device),
      },
    };
  }

  private async _saveDevice(
    device: DeviceConsumptionEnergyPreference,
    original?: DeviceConsumptionEnergyPreference
  ) {
    const devices = [...this._devices];
    const index = original ? this._deviceIndex(original) : -1;
    if (index === -1) {
      devices.push(device);
    } else {
      devices[index] = device;
    }
    await this._savePreferences(
      this._sanitizeParents(this._withDevices(devices))
    );
  }

  private _sanitizeParents(prefs: EnergyPreferences): EnergyPreferences {
    const devices = getResourceDevices(prefs, this.resource);
    const statIds = devices.map((d) => d.stat_consumption);
    return setResourceDevices(
      prefs,
      this.resource,
      devices.map((d) =>
        d.included_in_stat && !statIds.includes(d.included_in_stat)
          ? { ...d, included_in_stat: undefined }
          : d
      )
    );
  }

  private _deleteDeviceClicked(ev) {
    ev.stopPropagation();
    this._deleteDevice(ev.currentTarget.device);
  }

  private async _deleteDevice(
    device: DeviceConsumptionEnergyPreference
  ): Promise<boolean> {
    if (
      !(await showConfirmationDialog(this, {
        title: this._localize("ui.panel.config.energy.delete_source"),
      }))
    ) {
      return false;
    }

    const index = this._deviceIndex(device);
    if (index === -1) {
      return false;
    }
    try {
      await this._savePreferences(
        this._sanitizeParents(
          this._withDevices(
            this._devices.filter((_device, idx) => idx !== index)
          )
        )
      );
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._localize("ui.panel.config.energy.save_config_failed", {
          error: err.message,
        }),
      });
      return false;
    }
    return true;
  }

  private async _savePreferences(preferences: EnergyPreferences) {
    const result = await saveEnergyPreferences(
      this._api.callWS,
      this._connection.connection,
      this._ui.panelUrl,
      preferences
    );
    fireEvent(this, "value-changed", { value: result });
    return result;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      energyCardStyles,
      css`
        .issue-icon {
          color: var(--warning-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-energy-device-settings": EnergyDeviceSettings;
  }
}
