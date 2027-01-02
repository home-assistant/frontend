import {
  mdiAlertCircleOutline,
  mdiChartBox,
  mdiCheck,
  mdiDevices,
  mdiDownload,
  mdiInformationOutline,
  mdiPlus,
  mdiPoll,
  mdiQrcode,
  mdiRefresh,
  mdiShape,
  mdiTextBoxOutline,
  mdiTune,
  mdiVectorPolyline,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { goBack } from "../../../../../common/navigate";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import "../../../../../components/list/ha-list-nav";
import "../../../../../components/progress/ha-progress-ring";
import type { ConfigEntry } from "../../../../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  internationalizationContext,
  uiContext,
} from "../../../../../data/context";
import {
  ERROR_STATES,
  getConfigEntries,
} from "../../../../../data/config_entries";
import type {
  ZWaveJSClient,
  ZWaveJSNetwork,
  ZwaveJSProvisioningEntry,
} from "../../../../../data/zwave_js";
import {
  fetchZwaveDataCollectionStatus,
  fetchZwaveNetworkStatus,
  fetchZwaveProvisioningEntries,
  InclusionState,
  NodeStatus,
  ProvisioningEntryStatus,
  restoreZwaveNVM,
  subscribeS2Inclusion,
  subscribeZwaveNVMBackup,
} from "../../../../../data/zwave_js";
import { showConfigFlowDialog } from "../../../../../dialogs/config-flow/show-dialog-config-flow";
import { showAlertDialog } from "../../../../../dialogs/generic/show-dialog-box";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { Route } from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";
import { fileDownload } from "../../../../../util/file_download";
import { showZWaveJSAddNodeDialog } from "./add-node/show-dialog-zwave_js-add-node";
import { showZWaveJSRemoveNodeDialog } from "./show-dialog-zwave_js-remove-node";
import { renderAddShortcutTooltip } from "../../../../../mixins/keyboard-shortcut-mixin";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";

@customElement("zwave_js-config-dashboard")
class ZWaveJSConfigDashboard extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: (value) => value?.themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices?: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: ContextType<typeof entitiesContext>;

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public configEntryId!: string;

  @state() private _configEntry?: ConfigEntry;

  @state() private _network?: ZWaveJSNetwork;

  @state() private _provisioningEntries?: ZwaveJSProvisioningEntry[];

  @state() private _status?: ZWaveJSClient["state"];

  @state() private _dataCollectionOptIn?: boolean;

  @state() private _multipleNetworks = false;

  @query("#nvm-restore-file") private _restoreFileInput?: HTMLInputElement;

  private _dialogOpen = false;

  private _s2InclusionUnsubscribe?: Promise<UnsubscribeFunc>;

  private _unsubscribeBackup?: UnsubscribeFunc;

  private _unsubscribeRestore?: UnsubscribeFunc;

  @state() private _backupProgress?: number;

  @state() private _restoreProgress?: number;

  public connectedCallback() {
    super.connectedCallback();
    if (this._connection && this.hasUpdated && !this._dialogOpen) {
      this._subscribeS2Inclusion();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeS2Inclusion();
  }

  protected async firstUpdated() {
    if (this._connection) {
      if (this.isConnected) {
        this._subscribeS2Inclusion();
      }
      await this._fetchData();
      if (!this.isConnected) {
        return;
      }
      if (this._status === "connected") {
        const inclusion_state = this._network?.controller.inclusion_state;
        // show dialog if inclusion/exclusion is already in progress
        if (inclusion_state === InclusionState.Including) {
          this._openInclusionDialog(undefined, true);
        } else if (inclusion_state === InclusionState.Excluding) {
          this._removeNodeClicked();
        }
      }
    }
  }

  protected render() {
    if (!this._configEntry) {
      return nothing;
    }

    if (ERROR_STATES.includes(this._configEntry.state)) {
      return this._renderErrorScreen();
    }

    const provisioningDevices =
      this._provisioningEntries?.filter(
        (entry) =>
          !entry.nodeId && entry.status === ProvisioningEntryStatus.Active
      ).length ?? 0;
    const nodes = this._network?.controller.nodes ?? [];
    const offlineDevices = nodes.filter(
      (node) => node.status === NodeStatus.Dead
    ).length;
    // Not-ready nodes are included but their interview has not completed yet.
    // They are distinct from the provisioning entries, which are not included.
    const notReadyDevices = nodes.filter(
      (node) => !node.ready && node.status !== NodeStatus.Dead
    ).length;

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._i18n.localize(
          "ui.panel.config.zwave_js.navigation.general"
        )}
        back-path="/config/connectivity"
        has-fab
      >
        <ha-icon-button
          slot="toolbar-icon"
          @click=${this._fetchData}
          .path=${mdiRefresh}
          .label=${this._i18n.localize("ui.common.refresh")}
        ></ha-icon-button>
        <div class="container">
          ${
            this._network
              ? html`
                  ${this._renderNetworkStatus(
                    provisioningDevices,
                    offlineDevices,
                    notReadyDevices
                  )}
                  ${this._renderNetworkCard()} ${this._renderNavigationCard()}
                  ${this._renderBackupCard()}
                `
              : nothing
          }
        </div>
        <ha-button
          slot="fab"
          id="fab"
          size="l"
          @click=${this._addNodeClicked}
          .disabled=${
            this._status !== "connected" ||
            (this._network?.controller.inclusion_state !==
              InclusionState.Idle &&
              this._network?.controller.inclusion_state !==
                InclusionState.SmartStart)
          }
        >
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.zwave_js.common.add_node")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-subpage>
    `;
  }

  private _renderNetworkStatus(
    provisioningDevices: number,
    offlineDevices: number,
    notReadyDevices: number
  ) {
    const deviceOnline = this._status === "connected";
    const statusParts: string[] = [];
    if (offlineDevices > 0) {
      statusParts.push(
        this._i18n.localize(
          "ui.panel.config.zwave_js.dashboard.devices_offline",
          { count: offlineDevices }
        )
      );
    }
    if (notReadyDevices > 0) {
      statusParts.push(
        this._i18n.localize("ui.panel.config.zwave_js.dashboard.not_ready", {
          count: notReadyDevices,
        })
      );
    }
    if (provisioningDevices > 0) {
      statusParts.push(
        this._i18n.localize("ui.panel.config.zwave_js.dashboard.not_included", {
          count: provisioningDevices,
        })
      );
    }
    return html`
      <ha-card class="content network-status">
        <div class="card-content">
          <div class="heading">
            <div class="icon ${deviceOnline ? "online" : "offline"}">
              <ha-svg-icon
                .path=${deviceOnline ? mdiCheck : mdiAlertCircleOutline}
              ></ha-svg-icon>
            </div>
            <div class="details">
              ${
                this._multipleNetworks && this._configEntry
                  ? this._i18n.localize(
                      `ui.panel.config.zwave_js.network_status.${deviceOnline ? "online" : "offline"}_named`,
                      { name: this._configEntry.title }
                    )
                  : this._i18n.localize(
                      `ui.panel.config.zwave_js.network_status.${deviceOnline ? "online" : "offline"}`
                    )
              }<br />
              <small>
                ${this._i18n.localize(
                  `ui.panel.config.zwave_js.dashboard.devices`,
                  {
                    count:
                      this._network!.controller.nodes.length +
                      provisioningDevices,
                  }
                )}
              </small>
              <small class="offline">
                ${
                  statusParts.length > 0
                    ? html`(${statusParts.join(
                        ` ${this._i18n.localize("ui.common.and")} `
                      )})`
                    : nothing
                }
              </small>
            </div>
            <img
              class="logo"
              alt="Z-Wave"
              crossorigin="anonymous"
              referrerpolicy="no-referrer"
              src=${brandsUrl(
                {
                  domain: "zwave_js",
                  type: "icon",
                  darkOptimized: this._darkMode,
                },
                this._connection?.hassUrl()
              )}
            />
          </div>
        </div>
      </ha-card>
    `;
  }

  private _counts = memoizeOne(
    (
      devices: ContextType<typeof devicesContext> | undefined,
      entities: ContextType<typeof entitiesContext> | undefined,
      configEntryId: string
    ) => {
      const deviceIds = new Set(
        Object.values(devices ?? {})
          .filter((device) => device.config_entries.includes(configEntryId))
          .map((device) => device.id)
      );
      const entityCount = Object.values(entities ?? {}).filter(
        (entity) => entity.device_id && deviceIds.has(entity.device_id)
      ).length;
      return { deviceCount: deviceIds.size, entityCount };
    }
  );

  private _renderNetworkCard() {
    const { deviceCount, entityCount } = this._counts(
      this._devices,
      this._entities,
      this.configEntryId
    );

    return html`
      <ha-card class="network-card">
        <div class="card-header">
          ${this._i18n.localize(
            "ui.panel.config.zwave_js.dashboard.network_card_title"
          )}
          <ha-button
            appearance="filled"
            href=${`visualization?config_entry=${this.configEntryId}`}
          >
            <ha-svg-icon slot="start" .path=${mdiVectorPolyline}></ha-svg-icon>
            ${this._i18n.localize("ui.panel.config.zwave_js.dashboard.show_map")}
          </ha-button>
        </div>
        <div class="card-content network-card-content">
          <ha-list-nav
            .ariaLabel=${this._i18n.localize(
              "ui.panel.config.zwave_js.dashboard.network_card_title"
            )}
          >
            <ha-list-item-button
              href=${`/config/devices/dashboard?historyBack=1&config_entry=${this.configEntryId}&status=disabled`}
            >
              <ha-svg-icon slot="start" .path=${mdiDevices}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.device_count",
                  { count: deviceCount }
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              href=${`/config/entities?historyBack=1&config_entry=${this.configEntryId}`}
            >
              <ha-svg-icon slot="start" .path=${mdiShape}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.entity_count",
                  { count: entityCount }
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            ${
              this._provisioningEntries?.length
                ? html`<ha-list-item-button
                    href=${`provisioned?config_entry=${this.configEntryId}`}
                  >
                    <ha-svg-icon slot="start" .path=${mdiQrcode}></ha-svg-icon>
                    <div slot="headline">
                      ${this._i18n.localize(
                        "ui.panel.config.zwave_js.dashboard.provisioned_count",
                        { count: this._provisioningEntries.length }
                      )}
                    </div>
                    <ha-icon-next slot="end"></ha-icon-next>
                  </ha-list-item-button>`
                : nothing
            }
          </ha-list-nav>
        </div>
      </ha-card>
    `;
  }

  private _renderNavigationCard() {
    return html`
      <ha-card class="nav-card">
        <div class="card-content">
          <ha-list-nav
            .ariaLabel=${this._i18n.localize(
              "ui.panel.config.zwave_js.navigation.general"
            )}
          >
            <ha-list-item-button
              href=${`options?config_entry=${this.configEntryId}`}
            >
              <ha-svg-icon slot="start" .path=${mdiTune}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.options_title"
                )}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.options_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              href=${`statistics?config_entry=${this.configEntryId}`}
            >
              <ha-svg-icon slot="start" .path=${mdiPoll}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.navigation.statistics"
                )}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.statistics_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              href=${`logs?config_entry=${this.configEntryId}`}
            >
              <ha-svg-icon
                slot="start"
                .path=${mdiTextBoxOutline}
              ></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.navigation.logs"
                )}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.logs_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button href="/config/analytics?section=zwave">
              <ha-svg-icon slot="start" .path=${mdiChartBox}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.analytics_title"
                )}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.analytics_description"
                )}
              </div>
              <span slot="end">
                ${
                  this._dataCollectionOptIn !== undefined
                    ? this._i18n.localize(
                        `ui.panel.config.zwave_js.dashboard.analytics_${this._dataCollectionOptIn ? "on" : "off"}`
                      )
                    : nothing
                }
              </span>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              href=${`network-info?config_entry=${this.configEntryId}`}
            >
              <ha-svg-icon
                slot="start"
                .path=${mdiInformationOutline}
              ></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.network_info_title"
                )}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zwave_js.dashboard.network_info_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-nav>
        </div>
      </ha-card>
    `;
  }

  private _renderBackupCard() {
    return html`
      <ha-card class="nav-card">
        <div class="card-content">
          ${
            this._backupProgress !== undefined
              ? html`<div class="backup-progress">
                  <ha-progress-ring
                    size="small"
                    .value=${this._backupProgress}
                  ></ha-progress-ring>
                  ${this._i18n.localize(
                    "ui.panel.config.zwave_js.dashboard.nvm_backup.creating"
                  )}
                  ${this._backupProgress}%
                </div>`
              : this._restoreProgress !== undefined
                ? html`<div class="backup-progress">
                    <ha-progress-ring
                      size="small"
                      .value=${this._restoreProgress}
                    ></ha-progress-ring>
                    ${this._i18n.localize(
                      "ui.panel.config.zwave_js.dashboard.nvm_backup.restoring"
                    )}
                    ${this._restoreProgress}%
                  </div>`
                : html`<ha-list-base>
                    <ha-list-item-base>
                      <span slot="headline">
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.download_backup"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.download_backup_description"
                        )}
                      </span>
                      <ha-button
                        appearance="plain"
                        slot="end"
                        size="s"
                        @click=${this._downloadBackup}
                      >
                        <ha-svg-icon
                          .path=${mdiDownload}
                          slot="start"
                        ></ha-svg-icon>
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.download_action"
                        )}
                      </ha-button>
                    </ha-list-item-base>
                    <ha-list-item-base>
                      <span slot="headline">
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.restore_backup"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.restore_backup_description"
                        )}
                      </span>
                      <ha-button
                        appearance="plain"
                        slot="end"
                        size="s"
                        @click=${this._restoreButtonClick}
                      >
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.restore_action"
                        )}
                      </ha-button>
                      <input
                        type="file"
                        id="nvm-restore-file"
                        accept=".bin"
                        @change=${this._handleRestoreFileSelected}
                        style="display: none"
                      />
                    </ha-list-item-base>
                    <ha-list-item-base>
                      <span slot="headline">
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.migrate"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.migrate_description"
                        )}
                      </span>
                      <ha-button
                        appearance="plain"
                        slot="end"
                        size="s"
                        @click=${this._openConfigFlow}
                      >
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.dashboard.nvm_backup.migrate_action"
                        )}
                      </ha-button>
                    </ha-list-item-base>
                  </ha-list-base>`
          }
        </div>
      </ha-card>
    `;
  }

  private _renderErrorScreen() {
    const item = this._configEntry!;
    let stateText: Parameters<LocalizeFunc> | undefined;
    let stateTextExtra: TemplateResult | string | undefined;

    if (item.disabled_by) {
      stateText = [
        "ui.panel.config.integrations.config_entry.disable.disabled_cause",
        {
          cause:
            this._i18n.localize(
              `ui.panel.config.integrations.config_entry.disable.disabled_by.${item.disabled_by}`
            ) || item.disabled_by,
        },
      ];
      if (item.state === "failed_unload") {
        stateTextExtra = html`.
        ${this._i18n.localize(
          "ui.panel.config.integrations.config_entry.disable_restart_confirm"
        )}.`;
      }
    } else if (item.state === "not_loaded") {
      stateText = ["ui.panel.config.integrations.config_entry.not_loaded"];
    } else if (ERROR_STATES.includes(item.state)) {
      stateText = [
        `ui.panel.config.integrations.config_entry.state.${item.state}`,
      ];
      if (item.reason) {
        this._i18n.loadBackendTranslation("config", item.domain);
        stateTextExtra = html` ${
          this._i18n.localize(
            `component.${item.domain}.config.error.${item.reason}`
          ) || item.reason
        }`;
      } else {
        stateTextExtra = html`
          <br />
          <a href="/config/logs?search=zwave_js"
            >${this._i18n.localize(
              "ui.panel.config.integrations.config_entry.check_the_logs"
            )}</a
          >
        `;
      }
    }

    return html` ${
      stateText
        ? html`
            <div class="error-message">
              <ha-svg-icon .path=${mdiAlertCircleOutline}></ha-svg-icon>
              <h3>
                ${this._configEntry!.title}:
                ${this._i18n.localize(...stateText)}
              </h3>
              <p>${stateTextExtra}</p>
              <ha-button @click=${this._handleBack}>
                ${this._i18n.localize("ui.common.back")}
              </ha-button>
            </div>
          `
        : nothing
    }`;
  }

  private _handleBack(): void {
    goBack("/config/integrations/integration/zwave_js");
  }

  private _fetchData = async () => {
    if (!this.configEntryId) {
      return;
    }
    const configEntries = await getConfigEntries(this._api, {
      domain: "zwave_js",
    });
    this._multipleNetworks =
      configEntries.filter(
        (entry) => entry.disabled_by === null && entry.source !== "ignore"
      ).length > 1;
    this._configEntry = configEntries.find(
      (entry) => entry.entry_id === this.configEntryId
    );

    if (ERROR_STATES.includes(this._configEntry!.state)) {
      return;
    }

    const [network, provisioningEntries] = await Promise.all([
      fetchZwaveNetworkStatus(this._connection!.connection, {
        entry_id: this.configEntryId,
      }),
      fetchZwaveProvisioningEntries(this._api.callWS, this.configEntryId),
    ]);

    this._provisioningEntries = provisioningEntries;

    this._network = network;

    this._status = this._network.client.state;

    try {
      const status = await fetchZwaveDataCollectionStatus(
        this._api.callWS,
        this.configEntryId
      );
      this._dataCollectionOptIn =
        status.opted_in === true || status.enabled === true;
    } catch {
      // Data collection status is optional
    }
  };

  private async _addNodeClicked() {
    this._openInclusionDialog();
  }

  private async _removeNodeClicked() {
    showZWaveJSRemoveNodeDialog(this, {
      entryId: this.configEntryId!,
      skipConfirmation:
        this._network?.controller.inclusion_state === InclusionState.Excluding,
      onClose: this._fetchData,
    });
  }

  private async _openConfigFlow() {
    if (!this.configEntryId) {
      return;
    }
    showConfigFlowDialog(this, {
      startFlowHandler: "zwave_js",
      domain: "zwave_js",
      entryId: this.configEntryId,
    });
  }

  private async _downloadBackup() {
    try {
      this._backupProgress = 0;
      this._unsubscribeBackup = await subscribeZwaveNVMBackup(
        this._connection!.connection,
        this.configEntryId!,
        this._handleBackupMessage
      );
    } catch (err: any) {
      this._backupProgress = undefined;
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.zwave_js.dashboard.nvm_backup.backup_failed"
        ),
        text: err.message,
        warning: true,
      });
    }
  }

  private _restoreButtonClick() {
    this._restoreFileInput?.click();
  }

  private async _handleRestoreFileSelected(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const input = ev.target as HTMLInputElement;

    try {
      this._restoreProgress = 0;
      // Read the file as base64
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as ArrayBuffer;
          const base64 = btoa(
            new Uint8Array(result).reduce(
              (data, byte) => data + String.fromCharCode(byte),
              ""
            )
          );
          resolve(base64);
        };
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsArrayBuffer(file);
      });

      this._unsubscribeRestore = await restoreZwaveNVM(
        this._connection!.connection,
        this.configEntryId!,
        base64Data,
        this._handleRestoreMessage
      );
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.zwave_js.dashboard.nvm_backup.restore_failed"
        ),
        text: err.message,
        warning: true,
      });
      this._restoreProgress = undefined;
    }

    // Reset the file input so the same file can be selected again
    input.value = "";
  }

  private _openInclusionDialog(dsk?: string, inclusionOngoing = false) {
    if (!this._dialogOpen) {
      this._unsubscribeS2Inclusion();

      showZWaveJSAddNodeDialog(this, {
        entry_id: this.configEntryId!,
        dsk,
        onStop: this._handleInclusionDialogClosed,
        longRangeSupported: !!this._network?.controller?.supports_long_range,
        inclusionOngoing,
      });
      this._dialogOpen = true;
    }
  }

  private _handleInclusionDialogClosed = () => {
    // refresh the data after the dialog is closed. add a small delay for the inclusion state to update
    setTimeout(() => this._fetchData(), 100);
    this._dialogOpen = false;
    if (this.isConnected) {
      this._subscribeS2Inclusion();
    }
  };

  private _subscribeS2Inclusion() {
    this._unsubscribeS2Inclusion();
    this._s2InclusionUnsubscribe = subscribeS2Inclusion(
      this._connection!.connection,
      this.configEntryId,
      (message) => {
        this._openInclusionDialog(message.dsk);
      }
    );
  }

  private _unsubscribeS2Inclusion() {
    this._s2InclusionUnsubscribe
      ?.then((unsubscribe) => unsubscribe())
      .catch(() => undefined);
    this._s2InclusionUnsubscribe = undefined;
  }

  private _handleBackupMessage = (message: any) => {
    if (message.event === "finished") {
      this._backupProgress = undefined;
      this._unsubscribeBackup?.();
      this._unsubscribeBackup = undefined;
      try {
        const blob = new Blob(
          [Uint8Array.from(atob(message.data), (c) => c.charCodeAt(0))],
          { type: "application/octet-stream" }
        );
        const url = URL.createObjectURL(blob);
        fileDownload(
          url,
          `zwave_js_backup_${new Date().toISOString().replace(/[:.]/g, "-")}.bin`
        );
      } catch (err: any) {
        showAlertDialog(this, {
          title: this._i18n.localize(
            "ui.panel.config.zwave_js.dashboard.nvm_backup.backup_failed"
          ),
          text: err.message,
          warning: true,
        });
      }
    } else if (message.event === "nvm backup progress") {
      this._backupProgress = Math.round(
        (message.bytesRead / message.total) * 100
      );
    }
  };

  private _handleRestoreMessage = (message: any) => {
    if (message.event === "finished") {
      this._restoreProgress = undefined;
      this._unsubscribeRestore?.();
      this._unsubscribeRestore = undefined;

      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.zwave_js.dashboard.nvm_backup.restore_complete"
        ),
      });
      this._fetchData();
    } else if (message.event === "nvm convert progress") {
      // assume convert takes half the time of restore
      this._restoreProgress = Math.round(
        (message.bytesRead / message.total) * 50
      );
    } else if (message.event === "nvm restore progress") {
      this._restoreProgress =
        Math.round((message.bytesWritten / message.total) * 50) + 50;
    }
  };

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .error-message {
          display: flex;
          color: var(--primary-text-color);
          height: calc(100% - var(--header-height));
          padding: var(--ha-space-4);
          align-items: center;
          justify-content: center;
          flex-direction: column;
        }

        .error-message h3 {
          text-align: center;
          font-weight: var(--ha-font-weight-bold);
        }

        .error-message ha-svg-icon {
          color: var(--error-color);
          width: 64px;
          height: 64px;
        }

        .content {
          margin-top: var(--ha-space-6);
        }

        ha-card {
          margin: 0px auto var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }

        .network-card .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: var(--ha-space-2);
        }

        .network-card-content {
          padding-left: 0;
          padding-right: 0;
          padding-bottom: 0;
        }

        .nav-card {
          overflow: hidden;
        }

        .nav-card .card-content {
          padding: 0;
        }

        .network-status div.heading {
          display: flex;
          align-items: center;
          column-gap: var(--ha-space-4);
        }

        .network-status div.heading .logo {
          height: 40px;
          width: 40px;
          margin-inline-start: auto;
          object-fit: contain;
        }

        .network-status div.heading .icon {
          position: relative;
          border-radius: var(--ha-border-radius-2xl);
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          --icon-color: var(--primary-color);
        }

        .network-status div.heading .icon.online {
          --icon-color: var(--success-color);
        }

        .network-status div.heading .icon.offline {
          --icon-color: var(--error-color);
        }

        .network-status div.heading .icon::before {
          display: block;
          content: "";
          position: absolute;
          inset: 0;
          background-color: var(--icon-color, var(--primary-color));
          opacity: 0.2;
        }

        .network-status div.heading .icon ha-svg-icon {
          color: var(--icon-color, var(--primary-color));
          width: 24px;
          height: 24px;
        }

        .network-status div.heading .details {
          font-size: var(--ha-font-size-xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          color: var(--primary-text-color);
        }

        .network-status small {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          letter-spacing: 0.25px;
          color: var(--secondary-text-color);
        }

        .backup-progress {
          display: flex;
          align-items: center;
          padding: var(--ha-space-4);
          gap: var(--ha-space-4);
        }

        ha-button[size="s"] ha-svg-icon {
          --mdc-icon-size: 16px;
        }

        [hidden] {
          display: none;
        }

        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter)
            calc(var(--ha-space-16) + var(--safe-area-inset-bottom, 0px));
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave_js-config-dashboard": ZWaveJSConfigDashboard;
  }
}
