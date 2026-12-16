import {
  mdiBackupRestore,
  mdiFolder,
  mdiInformationOutline,
  mdiNas,
  mdiPencil,
  mdiPlayBox,
  mdiReload,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { navigate } from "../../../common/navigate";
import { blankBeforePercent } from "../../../common/translations/blank_before_percent";
import "../../../components/ha-alert";
import "../../../components/ha-bar";
import "../../../components/ha-button";
import "../../../components/ha-icon-button";
import "../../../components/ha-icon-next";
import "../../../components/ha-segmented-bar";
import type { Segment } from "../../../components/ha-segmented-bar";
import "../../../components/ha-spinner";
import "../../../components/ha-svg-icon";
import "../../../components/item/ha-list-item-base";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../data/context";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import type { HassioHostInfo, HostDisksUsage } from "../../../data/hassio/host";
import {
  fetchHassioHostInfo,
  fetchHostDisksUsage,
} from "../../../data/hassio/host";
import type { RecorderDatabaseUsage } from "../../../data/recorder";
import { fetchRecorderDatabaseUsage } from "../../../data/recorder";
import type {
  SupervisorMount,
  SupervisorMounts,
} from "../../../data/supervisor/mounts";
import {
  SupervisorMountState,
  SupervisorMountType,
  SupervisorMountUsage,
  fetchSupervisorMounts,
  reloadSupervisorMount,
  supervisorMountDescription,
} from "../../../data/supervisor/mounts";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-subpage";
import { panelIsReady } from "../../../layouts/panel-ready";
import type { HomeAssistantConfig, Route } from "../../../types";
import { bytesToString } from "../../../util/bytes-to-string";
import { showMoveDatadiskDialog } from "./show-dialog-move-datadisk";
import { showMountViewDialog } from "./show-dialog-view-mount";
import "./storage-breakdown-chart";
import "./storage-database-card";

@customElement("ha-config-section-storage")
class HaConfigSectionStorage extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig | undefined>({
    transformer: (value) => value?.config ?? undefined,
  })
  private _hassConfig?: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _error?: { code: string; message: string };

  @state() private _hostInfo?: HassioHostInfo;

  @state() private _storageInfo?: HostDisksUsage | null;

  @state() private _mountsInfo?: SupervisorMounts | null;

  // Keyed by mount name. A missing key means the request is still in flight;
  // null means it failed, and that row simply shows no usage.
  @state() private _mountUsage: Record<string, HostDisksUsage | null> = {};

  // Guards against a slow response from a previous reload landing in a newer one.
  private _mountUsageGeneration = 0;

  // Undefined until loaded, null when no recent report exists.
  @state() private _databaseUsage?: RecorderDatabaseUsage | null;

  @state() private _databaseLoading = false;

  @state() private _databaseAnalyzing = false;

  @state() private _databaseError?: string;

  private _databaseRequested = false;

  protected async firstUpdated(
    changedProps: PropertyValues<this>
  ): Promise<void> {
    super.firstUpdated(changedProps);
    if (this._hassConfig && isComponentLoaded(this._hassConfig, "hassio")) {
      await this._load();
    } else {
      this._mountsInfo = null;
    }
    await panelIsReady(this);
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    // Recorder can finish loading after the page mounted during startup
    if (
      changedProps.has("_hassConfig") &&
      !this._databaseRequested &&
      this._hassConfig &&
      isComponentLoaded(this._hassConfig, "recorder")
    ) {
      this._databaseRequested = true;
      this._loadDatabaseUsage();
    }
  }

  protected render(): TemplateResult | typeof nothing {
    if (this._mountsInfo === undefined) {
      return nothing;
    }
    const validMounts = this._mountsInfo?.mounts.filter((mount) =>
      [
        SupervisorMountType.CIFS,
        SupervisorMountType.DISK,
        SupervisorMountType.NFS,
      ].includes(mount.type)
    );
    const isHAOS = this._hostInfo?.features.includes("haos");
    const hasRecorder =
      !!this._hassConfig && isComponentLoaded(this._hassConfig, "recorder");
    return html`
      <hass-subpage
        back-path="/config/system"
        .narrow=${this.narrow}
        .header=${this._i18n.localize("ui.panel.config.storage.caption")}
      >
        <div class="content">
          ${
            this._error
              ? html`
                  <ha-alert alert-type="error"
                    >${this._error.message || this._error.code}</ha-alert
                  >
                `
              : ""
          }
          ${
            this._hostInfo
              ? html`
                  <ha-card
                    outlined
                    .header=${this._i18n.localize(
                      "ui.panel.config.storage.disk_metrics"
                    )}
                  >
                    <div class="card-content">
                      <storage-breakdown-chart
                        .hostInfo=${this._hostInfo}
                        .storageInfo=${this._storageInfo}
                      ></storage-breakdown-chart>
                      ${this._renderDiskLifeTime(this._hostInfo.disk_life_time)}
                    </div>
                    ${
                      this._hostInfo
                        ? html`<div class="card-actions">
                            <ha-button
                              appearance="plain"
                              @click=${this._moveDatadisk}
                            >
                              ${this._i18n.localize(
                                "ui.panel.config.storage.datadisk.title"
                              )}
                            </ha-button>
                          </div>`
                        : nothing
                    }
                  </ha-card>
                `
              : ""
          }
          ${
            this._hassConfig && isComponentLoaded(this._hassConfig, "hassio")
              ? this._renderMounts(validMounts, isHAOS)
              : nothing
          }
          ${
            hasRecorder
              ? html`<storage-database-card
                  .narrow=${this.narrow}
                  .usage=${this._databaseUsage}
                  .loading=${this._databaseLoading}
                  .analyzing=${this._databaseAnalyzing}
                  .error=${this._databaseError}
                  @database-analyze=${this._analyzeDatabase}
                ></storage-database-card>`
              : nothing
          }
        </div>
      </hass-subpage>
    `;
  }

  private _renderMounts(
    validMounts: SupervisorMount[] | undefined,
    isHAOS: boolean | undefined
  ) {
    return html`
      <ha-card
        outlined
        .header=${this._i18n.localize(
          "ui.panel.config.storage.network_mounts.title"
        )}
      >
        ${
          this._mountsInfo === null
            ? html`<ha-alert
                class="mounts-not-supported"
                alert-type="warning"
                .title=${this._i18n.localize(
                  "ui.panel.config.storage.network_mounts.not_supported.title"
                )}
              >
                ${
                  isHAOS
                    ? html`${this._i18n.localize(
                          "ui.panel.config.storage.network_mounts.not_supported.os",
                          { version: "10.2" }
                        )}
                        <ha-button
                          appearance="plain"
                          slot="action"
                          @click=${this._navigateToUpdates}
                        >
                          ${this._i18n.localize(
                            "ui.panel.config.storage.network_mounts.not_supported.navigate_to_updates"
                          )}
                        </ha-button>`
                    : this._i18n.localize(
                        "ui.panel.config.storage.network_mounts.not_supported.supervised"
                      )
                }
              </ha-alert>`
            : validMounts?.length
              ? html`<ha-list-base
                  aria-label=${this._i18n.localize(
                    "ui.panel.config.storage.network_mounts.title"
                  )}
                >
                  ${validMounts.map((mount) =>
                    mount.state === SupervisorMountState.ACTIVE
                      ? html`<ha-list-item-button
                          .mount=${mount}
                          @click=${this._changeMount}
                        >
                          ${this._renderMountContent(mount)}
                          <ha-icon-next slot="end"></ha-icon-next>
                        </ha-list-item-button>`
                      : html`<ha-list-item-base>
                          ${this._renderMountContent(mount)}
                          <div slot="end" class="mount-actions">
                            <ha-icon-button
                              .mount=${mount}
                              .label=${this._i18n.localize(
                                "ui.panel.config.storage.network_mounts.reload"
                              )}
                              @click=${this._reloadMount}
                              .path=${mdiReload}
                            ></ha-icon-button>
                            <ha-icon-button
                              .mount=${mount}
                              .label=${this._i18n.localize("ui.common.edit")}
                              @click=${this._changeMount}
                              .path=${mdiPencil}
                            ></ha-icon-button>
                          </div>
                        </ha-list-item-base>`
                  )}
                </ha-list-base>`
              : html`<div class="no-mounts">
                  <ha-svg-icon .path=${mdiNas}></ha-svg-icon>
                  <p>
                    ${this._i18n.localize(
                      "ui.panel.config.storage.network_mounts.no_mounts"
                    )}
                  </p>
                </div>`
        }
        ${
          this._mountsInfo !== null
            ? html`<div class="card-actions">
                <ha-button appearance="plain" @click=${this._addMount}>
                  ${this._i18n.localize(
                    "ui.panel.config.storage.network_mounts.add_title"
                  )}
                </ha-button>
              </div>`
            : nothing
        }
      </ha-card>
    `;
  }

  private _renderDiskLifeTime(diskLifeTime: number | null) {
    if (diskLifeTime === null) {
      return nothing;
    }

    const segments: Segment[] = [
      {
        color: "var(--primary-color)",
        value: diskLifeTime,
      },
      {
        color:
          "var(--ha-bar-background-color, var(--secondary-background-color))",
        value: 100 - diskLifeTime,
      },
    ];

    return html`
      <ha-segmented-bar
        .heading=${this._i18n.localize("ui.panel.config.storage.lifetime")}
        .description=${this._i18n.localize(
          "ui.panel.config.storage.lifetime_description",
          {
            lifetime: `${diskLifeTime}${blankBeforePercent(this._i18n.locale)}%`,
          }
        )}
        .segments=${segments}
        hide-legend
        hide-tooltip
      >
        <ha-tooltip slot="extra">
          <ha-icon-button
            .path=${mdiInformationOutline}
            .label=${this._i18n.localize("ui.common.more_info")}
            hide-title
            class="help-button"
          ></ha-icon-button>
          <p class="metric-description" slot="content">
            ${this._i18n.localize(
              "ui.panel.config.storage.lifetime_used_description"
            )}
          </p>
        </ha-tooltip>
      </ha-segmented-bar>
    `;
  }

  private _renderMountContent(mount: SupervisorMount) {
    return html`
      <div slot="start" class="mount-icon">
        <ha-svg-icon
          .path=${
            mount.usage === SupervisorMountUsage.MEDIA
              ? mdiPlayBox
              : mount.usage === SupervisorMountUsage.SHARE
                ? mdiFolder
                : mdiBackupRestore
          }
        ></ha-svg-icon>
      </div>
      <span slot="headline" class="mount-state-${mount.state || "unknown"}">
        ${mount.name}
      </span>
      <span slot="supporting-text" class="mount-details">
        <span class="mount-address">
          ${supervisorMountDescription(mount)}
        </span>
        ${this._renderMountUsage(mount)}
      </span>
    `;
  }

  private _renderMountUsage(mount: SupervisorMount) {
    if (mount.state !== SupervisorMountState.ACTIVE) {
      return nothing;
    }
    if (!(mount.name in this._mountUsage)) {
      return html`<div class="mount-usage">
        <ha-spinner size="tiny"></ha-spinner>
      </div>`;
    }
    const usage = this._mountUsage[mount.name];
    // Without a total there is no ratio to show, so show nothing rather than a
    // bar that means something else.
    if (!usage?.total_bytes) {
      return nothing;
    }
    const percent = (usage.used_bytes / usage.total_bytes) * 100;
    return html`<div class="mount-usage">
      <ha-bar
        class=${classMap({
          "target-warning": percent > 85,
          "target-critical": percent > 95,
        })}
        .value=${percent}
      ></ha-bar>
      <span>
        ${this._i18n.localize("ui.panel.config.storage.detailed_description", {
          used: bytesToString(usage.used_bytes),
          total: bytesToString(usage.total_bytes),
        })}
      </span>
    </div>`;
  }

  private async _load() {
    this._loadStorageInfo();
    try {
      this._hostInfo = await fetchHassioHostInfo(this._api.callWS);
    } catch (err: any) {
      this._error = err.message || err;
    }
    if (this._hostInfo?.features.includes("mount")) {
      await this._reloadMounts();
    } else {
      this._mountsInfo = null;
    }
  }

  private async _loadStorageInfo() {
    try {
      this._storageInfo = await fetchHostDisksUsage(
        this._api.callWS,
        "default",
        3
      );
    } catch (err: any) {
      this._error = err.message || err;
      this._storageInfo = null;
    }
  }

  private async _loadDatabaseUsage(): Promise<void> {
    this._databaseLoading = true;
    this._databaseError = undefined;
    try {
      this._databaseUsage = await fetchRecorderDatabaseUsage(this._api.callWS);
    } catch (err: any) {
      this._databaseError = this._databaseErrorMessage(err);
    } finally {
      this._databaseLoading = false;
    }
  }

  private async _analyzeDatabase(): Promise<void> {
    this._databaseAnalyzing = true;
    this._databaseError = undefined;
    try {
      this._databaseUsage = await fetchRecorderDatabaseUsage(
        this._api.callWS,
        true
      );
    } catch (err: any) {
      this._databaseError = this._databaseErrorMessage(err);
    } finally {
      this._databaseAnalyzing = false;
    }
  }

  private _databaseErrorMessage(err: any): string {
    switch (err.code) {
      case "recorder_not_ready":
        return this._i18n.localize(
          "ui.panel.config.storage.database.errors.recorder_not_ready"
        );
      case "migration_in_progress":
        return this._i18n.localize(
          "ui.panel.config.storage.database.errors.migration_in_progress"
        );
      default:
        return err.message || err.code || String(err);
    }
  }

  private _moveDatadisk(): void {
    showMoveDatadiskDialog(this, {
      hostInfo: this._hostInfo!,
    });
  }

  private async _navigateToUpdates(): Promise<void> {
    navigate("/config/updates");
  }

  private async _reloadMount(ev: Event): Promise<void> {
    ev.stopPropagation();
    const mount: SupervisorMount = (ev.currentTarget as any).mount;
    try {
      await reloadSupervisorMount(this._api.callWS, mount);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.storage.network_mounts.errors.reload",
          { mount: mount.name }
        ),
        text: extractApiErrorMessage(err),
      });
      return;
    }
    await this._reloadMounts();
  }

  private _addMount(): void {
    showMountViewDialog(this, {
      reloadMounts: () => this._reloadMounts(),
    });
  }

  private _changeMount(ev: Event): void {
    ev.stopPropagation();
    showMountViewDialog(this, {
      mount: (ev.currentTarget as any).mount,
      reloadMounts: () => this._reloadMounts(),
    });
  }

  private async _reloadMounts(): Promise<void> {
    try {
      this._mountsInfo = await fetchSupervisorMounts(this._api.callWS);
    } catch (err: any) {
      this._error = err.message || err;
      this._mountsInfo = null;
    }
    this._loadMountUsage();
  }

  // Deliberately not awaited: a mount on a slow or unreachable server can take
  // ~30 s to answer, and the rows must paint before then. Only active mounts are
  // asked, since the endpoint has nothing to report for the others.
  private _loadMountUsage(): void {
    const generation = ++this._mountUsageGeneration;
    this._mountUsage = {};
    this._mountsInfo?.mounts
      .filter((mount) => mount.state === SupervisorMountState.ACTIVE)
      .forEach((mount) => {
        fetchHostDisksUsage(this._api.callWS, mount.name).then(
          (usage) => this._setMountUsage(generation, mount.name, usage),
          () => this._setMountUsage(generation, mount.name, null)
        );
      });
  }

  private _setMountUsage(
    generation: number,
    name: string,
    usage: HostDisksUsage | null
  ): void {
    if (generation !== this._mountUsageGeneration) {
      return;
    }
    this._mountUsage = { ...this._mountUsage, [name]: usage };
  }

  static styles = css`
    .content {
      padding: 28px var(--ha-content-gutter) 0;
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
    }
    .card-actions {
      display: flex;
      justify-content: flex-end;
    }
    ha-card {
      margin-bottom: 12px;
      justify-content: space-between;
      flex-direction: column;
      display: flex;
    }
    .card-content {
      display: flex;
      justify-content: space-between;
      flex-direction: column;
    }

    .loading-container {
      position: relative;
    }

    .loading-overlay {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background-color: rgba(var(--rgb-card-background-color), 0.75);
      display: flex;
      justify-content: center;
      align-items: center;
    }

    .mount-state-failed {
      color: var(--error-color);
    }
    .mount-state-inactive,
    .mount-state-unknown {
      color: var(--warning-color);
    }

    .mount-details {
      white-space: normal;
    }

    .mount-address {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .mount-usage {
      display: flex;
      align-items: center;
      gap: var(--ha-space-2);
      margin-top: var(--ha-space-1);
    }

    .mount-usage ha-bar {
      flex: 0 0 72px;
      display: flex;
      align-self: center;
      --ha-bar-primary-color: var(--metric-bar-ok-color, var(--success-color));
    }

    .mount-usage ha-bar.target-warning {
      --ha-bar-primary-color: var(
        --metric-bar-warning-color,
        var(--warning-color)
      );
    }

    .mount-usage ha-bar.target-critical {
      --ha-bar-primary-color: var(
        --metric-bar-critical-color,
        var(--error-color)
      );
    }

    .mounts-not-supported {
      padding: 0 16px 16px;
    }

    .mount-actions {
      display: flex;
      margin-inline-end: calc(var(--ha-space-3) * -1);
    }

    .help-button {
      --ha-icon-button-size: 20px;
      --mdc-icon-size: 20px;
      color: var(--secondary-text-color);
    }

    .no-mounts {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .no-mounts ha-svg-icon {
      background-color: var(--light-primary-color);
      color: var(--secondary-text-color);
      padding: 16px;
      border-radius: var(--ha-border-radius-circle);
      margin-bottom: 8px;
    }
    ha-list-base {
      --ha-list-padding: var(--ha-space-2) 0;
    }
    ha-svg-icon,
    ha-icon-next {
      width: 24px;
    }
    .mount-icon {
      display: flex;
      justify-content: center;
      width: 40px;
    }
    .mount-icon,
    .mount-actions,
    ha-list-item-button ha-icon-next {
      color: var(--secondary-text-color);
    }

    ha-alert {
      --ha-alert-icon-size: 24px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-section-storage": HaConfigSectionStorage;
  }
}
