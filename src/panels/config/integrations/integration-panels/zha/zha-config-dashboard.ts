import type { ContextType } from "@lit/context";
import {
  mdiAlertCircleOutline,
  mdiCheck,
  mdiDevices,
  mdiDownload,
  mdiFolderMultipleOutline,
  mdiHeartPulse,
  mdiInformationOutline,
  mdiPlus,
  mdiShape,
  mdiTune,
  mdiVectorPolyline,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../../../common/config/is_component_loaded";
import { consume } from "../../../../../common/decorators/consume";
import type { HASSDomCurrentTargetEvent } from "../../../../../common/dom/fire_event";
import { navigate } from "../../../../../common/navigate";
import "../../../../../components/buttons/ha-progress-button";
import type { HaProgressButton } from "../../../../../components/buttons/ha-progress-button";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import { animationStyles } from "../../../../../resources/theme/animations.globals";

import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import "../../../../../components/list/ha-list-nav";
import type { ConfigEntry } from "../../../../../data/config_entries";
import { getConfigEntries } from "../../../../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  fullEntitiesContext,
  internationalizationContext,
  uiContext,
} from "../../../../../data/context";
import type { EntityRegistryEntry } from "../../../../../data/entity/entity_registry";
import type {
  ZHAConfiguration,
  ZHADevice,
  ZHANetworkBackupAndMetadata,
} from "../../../../../data/zha";
import {
  createZHANetworkBackup,
  fetchDevices,
  fetchGroups,
  fetchZHAConfiguration,
} from "../../../../../data/zha";
import { showOptionsFlowDialog } from "../../../../../dialogs/config-flow/show-dialog-options-flow";
import { showAlertDialog } from "../../../../../dialogs/generic/show-dialog-box";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { Route } from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";
import { fileDownload } from "../../../../../util/file_download";
import { renderConfigEntryError } from "../../render-config-entry-error";
import {
  attentionCount,
  devicesWithEntities,
  findings,
  managedDevices,
} from "./network-health";
import { renderAddShortcutTooltip } from "../../../../../mixins/keyboard-shortcut-mixin";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";

@customElement("zha-config-dashboard")
class ZHAConfigDashboard extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _configEntry?: ConfigEntry;

  @state() private _configuration?: ZHAConfiguration;

  @state() private _offlineDevices = 0;

  @state() private _devices?: ZHADevice[];

  /** The full registry, as the display registry leaves out disabled entities. */
  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  private _entityReg?: EntityRegistryEntry[];

  @state() private _totalGroups?: number;

  @state() private _asyncDataLoaded = false;

  @state() private _error?: string;

  @state() private _generatingBackup = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _haDevices!: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: (ui) => ui?.themes?.darkMode,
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

  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    if (!isComponentLoaded(this._config.config, "zha")) {
      navigate("/config/integrations", { replace: true });
      return;
    }
    this._i18n.loadBackendTranslation("config_panel", "zha", false);
    this._load();
  }

  private async _load(): Promise<void> {
    await this._fetchConfigEntry();
    if (!this.isConnected) {
      return;
    }
    if (!this._configEntry) {
      navigate("/config/integrations/integration/zha", { replace: true });
      return;
    }
    // Core only has the ZHA commands once the config entry is loaded
    if (this._configEntry.state !== "loaded") {
      return;
    }
    this._fetchConfiguration();
    this._fetchDevicesAndGroups();
  }

  protected render(): TemplateResult {
    if (!this._configEntry) {
      return html`
        <hass-subpage
          .narrow=${this.narrow}
          .header=${this._i18n.localize("ui.panel.config.zha.network.caption")}
          back-path="/config/connectivity"
        >
          <div class="loading">
            <ha-spinner></ha-spinner>
          </div>
        </hass-subpage>
      `;
    }

    const configEntry = this._configEntry;
    const devices = Object.values(this._haDevices ?? {}).filter((device) =>
      device.config_entries.includes(configEntry.entry_id)
    );
    const deviceCount = devices.length;

    let entityCount = 0;
    for (const entity of Object.values(this._entities ?? {})) {
      if (entity.platform === "zha") {
        entityCount++;
      }
    }
    const deviceOnline =
      configEntry.state === "loaded" &&
      (this._offlineDevices < deviceCount || deviceCount === 0);
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._i18n.localize("ui.panel.config.zha.network.caption")}
        back-path="/config/connectivity"
        has-fab
      >
        <div class="container">
          ${this._renderNetworkStatus(deviceOnline, deviceCount)}
          ${this._renderMyNetworkCard(deviceCount, entityCount)}
          ${this._renderNavigationCard()} ${this._renderBackupCard()}
        </div>

        <a href="/config/zha/add" slot="fab" id="fab">
          <ha-button size="l">
            <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
            ${this._i18n.localize("ui.panel.config.zha.add_device")}
          </ha-button>
        </a>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-subpage>
    `;
  }

  private _renderNetworkStatus(deviceOnline: boolean, totalDevices: number) {
    return html`
      <ha-card class="content network-status">
        ${
          this._configEntry!.state !== "loaded"
            ? html`<ha-alert alert-type="error">
                ${this._i18n.localize(
                  `ui.panel.config.integrations.config_entry.state.${this._configEntry!.state}`
                )}:
                ${renderConfigEntryError(this._i18n, this._configEntry!)}
              </ha-alert>`
            : this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
        }
        <div class="card-content">
          <div class="heading">
            <div class="icon ${deviceOnline ? "success" : "error"}">
              <ha-svg-icon
                .path=${deviceOnline ? mdiCheck : mdiAlertCircleOutline}
              ></ha-svg-icon>
            </div>
            <div class="details">
              ${this._i18n.localize(
                `ui.panel.config.zha.configuration_page.status_${deviceOnline ? "online" : "offline"}`
              )}<br />
              <small>
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.devices",
                  { count: totalDevices }
                )}
              </small>
              <small class="offline">
                ${
                  this._asyncDataLoaded && this._offlineDevices > 0
                    ? html`(${this._i18n.localize(
                        "ui.panel.config.zha.configuration_page.devices_offline",
                        { count: this._offlineDevices }
                      )})`
                    : nothing
                }
              </small>
            </div>
            <img
              class="logo"
              alt="Zigbee"
              crossorigin="anonymous"
              referrerpolicy="no-referrer"
              src=${brandsUrl(
                {
                  domain: "zha",
                  type: "icon",
                  darkOptimized: this._darkMode,
                },
                this._connection.hassUrl()
              )}
            />
          </div>
        </div>
      </ha-card>
    `;
  }

  private _renderMyNetworkCard(deviceCount: number, entityCount: number) {
    return html`
      <ha-card class="nav-card">
        <div class="card-header">
          ${this._i18n.localize(
            "ui.panel.config.zha.configuration_page.my_network_title"
          )}
          <ha-button appearance="filled" href="/config/zha/visualization">
            <ha-svg-icon slot="start" .path=${mdiVectorPolyline}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.zha.configuration_page.show_map"
            )}
          </ha-button>
        </div>
        <div class="card-content">
          <ha-list-nav
            .ariaLabel=${this._i18n.localize(
              "ui.panel.config.zha.configuration_page.my_network_title"
            )}
          >
            <ha-list-item-button
              wrap-headline
              href=${`/config/devices/dashboard?historyBack=1&config_entry=${this._configEntry?.entry_id}&status=disabled`}
            >
              <ha-svg-icon slot="start" .path=${mdiDevices}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.device_count",
                  { count: deviceCount }
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              wrap-headline
              href=${`/config/entities?historyBack=1&config_entry=${this._configEntry?.entry_id}`}
            >
              <ha-svg-icon slot="start" .path=${mdiShape}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.entity_count",
                  { count: entityCount }
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button wrap-headline href="/config/zha/groups">
              <ha-svg-icon
                slot="start"
                .path=${mdiFolderMultipleOutline}
              ></ha-svg-icon>
              <div
                slot="headline"
                class=${
                  this._asyncDataLoaded && this._totalGroups !== undefined
                    ? "fade-in"
                    : ""
                }
              >
                ${
                  this._asyncDataLoaded && this._totalGroups !== undefined
                    ? this._i18n.localize(
                        "ui.panel.config.zha.configuration_page.group_count",
                        { count: this._totalGroups }
                      )
                    : this._i18n.localize(
                        "ui.panel.config.zha.groups.groups.caption"
                      )
                }
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
          </ha-list-nav>
        </div>
      </ha-card>
    `;
  }

  private _renderNavigationCard() {
    const healthAttention =
      this._devices && this._entityReg
        ? this._healthAttention(
            this._devices,
            this._entityReg,
            this._haDevices ?? {}
          )
        : 0;
    const dynamicSections = this._configuration
      ? Object.keys(this._configuration.schemas).filter(
          (section) => section !== "zha_options"
        )
      : [];

    return html`
      <ha-card class="nav-card">
        <div class="card-content">
          <ha-list-nav
            .ariaLabel=${this._i18n.localize(
              "ui.panel.config.zha.configuration_page.options_title"
            )}
          >
            <ha-list-item-button
              wrap-headline
              wrap-supporting-text
              href="/config/zha/options"
            >
              <ha-svg-icon slot="start" .path=${mdiTune}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.options_title"
                )}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.options_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              wrap-headline
              wrap-supporting-text
              href="/config/zha/network-info"
            >
              <ha-svg-icon
                slot="start"
                .path=${mdiInformationOutline}
              ></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.network_info_title"
                )}
              </div>
              <div slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.network_info_description"
                )}
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button href="/config/zha/network-health">
              <ha-svg-icon slot="start" .path=${mdiHeartPulse}></ha-svg-icon>
              <div slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.network_health_title"
                )}
              </div>
              <div slot="supporting-text">
                ${
                  healthAttention
                    ? html`<span class="attention">
                        <span class="attention-dot"></span>
                        ${this._i18n.localize(
                          "ui.panel.config.zha.configuration_page.network_health_attention",
                          { count: healthAttention }
                        )}
                      </span>`
                    : this._i18n.localize(
                        "ui.panel.config.zha.configuration_page.network_health_description"
                      )
                }
              </div>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            ${dynamicSections.map(
              (section) => html`
                <ha-list-item-button
                  wrap-headline
                  href=${`/config/zha/section/${section}`}
                >
                  <ha-svg-icon slot="start" .path=${mdiTune}></ha-svg-icon>
                  <div slot="headline">
                    ${
                      this._i18n.localize(
                        `component.zha.config_panel.${section}.title`
                      ) || section
                    }
                  </div>
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>
              `
            )}
          </ha-list-nav>
        </div>
      </ha-card>
    `;
  }

  private _renderBackupCard() {
    return html`
      <ha-card class="nav-card">
        <div class="card-content">
          <ha-list-base>
            <ha-list-item-base wrap-headline wrap-supporting-text>
              <span slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.download_backup"
                )}
              </span>
              <span slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.download_backup_description"
                )}
              </span>
              <ha-progress-button
                appearance="plain"
                slot="end"
                size="s"
                .iconPath=${mdiDownload}
                .progress=${this._generatingBackup}
                .disabled=${this._configEntry?.state !== "loaded"}
                @click=${this._createAndDownloadBackup}
              >
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.download_backup_action"
                )}
              </ha-progress-button>
            </ha-list-item-base>
            <ha-list-item-base wrap-headline wrap-supporting-text>
              <span slot="headline">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.migrate_radio"
                )}
              </span>
              <span slot="supporting-text">
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.migrate_radio_description"
                )}
              </span>
              <ha-button
                appearance="plain"
                slot="end"
                size="s"
                @click=${this._openOptionFlow}
              >
                ${this._i18n.localize(
                  "ui.panel.config.zha.configuration_page.migrate_radio_action"
                )}
              </ha-button>
            </ha-list-item-base>
          </ha-list-base>
        </div>
      </ha-card>
    `;
  }

  private async _fetchConfigEntry(): Promise<void> {
    const configEntries = await getConfigEntries(this._api, {
      domain: "zha",
    });
    this._configEntry = configEntries.find(
      (entry) => entry.disabled_by === null && entry.source !== "ignore"
    );
  }

  private async _fetchConfiguration(): Promise<void> {
    this._configuration = await fetchZHAConfiguration(this._api.callWS);
  }

  private async _createAndDownloadBackup(
    ev: HASSDomCurrentTargetEvent<HaProgressButton>
  ): Promise<void> {
    // Captured up front: currentTarget is null once the first await resolves.
    const button = ev.currentTarget;
    let backup_and_metadata: ZHANetworkBackupAndMetadata;

    // Reading the backup from the coordinator can take 5-30 seconds.
    this._generatingBackup = true;

    try {
      backup_and_metadata = await createZHANetworkBackup(this._api.callWS);
    } catch (err: any) {
      button.actionError();
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.zha.configuration_page.backup_failed"
        ),
        text: err.message,
        warning: true,
      });
      return;
    } finally {
      this._generatingBackup = false;
    }

    const backupTime: Date = new Date(
      Date.parse(backup_and_metadata.backup.backup_time)
    );
    let basename = `ZHA backup ${backupTime.toISOString().replace(/:/g, "-")}`;

    if (!backup_and_metadata.is_complete) {
      basename = `Incomplete ${basename}`;
    }

    const blob = new Blob(
      [JSON.stringify(backup_and_metadata.backup, null, 4)],
      { type: "application/json" }
    );
    fileDownload(URL.createObjectURL(blob), `${basename}.json`);
    button.actionSuccess();

    if (!backup_and_metadata.is_complete) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.zha.configuration_page.backup_incomplete_title"
        ),
        text: this._i18n.localize(
          "ui.panel.config.zha.configuration_page.backup_incomplete_text"
        ),
      });
    }
  }

  private _openOptionFlow() {
    if (!this._configEntry) {
      return;
    }
    showOptionsFlowDialog(this, this._configEntry);
  }

  /**
   * How many devices need attention on the network health page. Only those
   * findings count here, so battery readings are not needed.
   */
  private _healthAttention = memoizeOne(
    (
      devices: ZHADevice[],
      entityReg: EntityRegistryEntry[],
      haDevices: NonNullable<ContextType<typeof devicesContext>>
    ): number => {
      const withEntities = devicesWithEntities(entityReg);
      return attentionCount(
        findings(managedDevices(devices), {
          batteryLevel: () => null,
          isDisabled: (device) =>
            Boolean(haDevices[device.device_reg_id]?.disabled_by),
          hasRegisteredEntities: (device) =>
            withEntities.has(device.device_reg_id),
        })
      );
    }
  );

  private async _fetchDevicesAndGroups(): Promise<void> {
    const [devicesResult, groupsResult] = await Promise.allSettled([
      fetchDevices(this._api.callWS),
      fetchGroups(this._api.callWS),
    ]);

    if (devicesResult.status === "fulfilled") {
      this._offlineDevices = devicesResult.value.filter(
        (d) => !d.available
      ).length;
      this._devices = devicesResult.value;
    } else {
      this._error = devicesResult.reason?.message || devicesResult.reason;
    }

    if (groupsResult.status === "fulfilled") {
      this._totalGroups = groupsResult.value.length;
    }

    this._asyncDataLoaded = true;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      animationStyles,
      css`
        .attention {
          display: inline-flex;
          align-items: center;
          gap: var(--ha-space-2);
        }

        .attention-dot {
          width: 8px;
          height: 8px;
          border-radius: var(--ha-border-radius-circle);
          background-color: var(--error-color);
          flex-shrink: 0;
        }

        ha-card {
          margin: auto;
          margin-top: var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }

        .nav-card .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: var(--ha-space-2);
        }

        .nav-card {
          overflow: hidden;
        }

        .nav-card .card-content {
          padding: 0;
        }

        .content {
          margin-top: var(--ha-space-6);
        }

        .loading {
          display: flex;
          justify-content: center;
          padding: var(--ha-space-12);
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

        .network-status div.heading .icon.success {
          --icon-color: var(--success-color);
        }

        .network-status div.heading .icon.error {
          --icon-color: var(--error-color);
        }

        .network-status div.heading .icon::before {
          display: block;
          content: "";
          position: absolute;
          inset: 0;
          background-color: var(--icon-color);
          opacity: 0.2;
        }

        .network-status div.heading .icon ha-svg-icon {
          color: var(--icon-color);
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

        .network-status small.offline,
        .fade-in {
          animation: fade-in var(--ha-animation-duration-slow) ease-in;
        }

        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter)
            calc(var(--ha-space-20) + var(--safe-area-inset-bottom, 0px));
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zha-config-dashboard": ZHAConfigDashboard;
  }
}
