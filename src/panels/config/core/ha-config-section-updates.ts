import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiDotsVertical,
  mdiLocationEnter,
  mdiLocationExit,
  mdiRefresh,
} from "@mdi/js";
import type {
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { TemplateResult, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { supportsFeature } from "../../../common/entity/supports-feature";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import "../../../components/animation/ha-fade-in";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-next";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import "../../../components/entity/state-badge";
import "../../../components/ha-spinner";
import type { ManagerState } from "../../../data/backup_manager";
import { subscribeBackupEvents } from "../../../data/backup_manager";
import type { EntitySources } from "../../../data/entity/entity_sources";
import { fetchEntitySourcesWithCache } from "../../../data/entity/entity_sources";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import type {
  HassioSupervisorInfo,
  SupervisorOptions,
} from "../../../data/hassio/supervisor";
import {
  fetchHassioSupervisorInfo,
  reloadSupervisor,
  setSupervisorOption,
} from "../../../data/hassio/supervisor";
import { domainToName } from "../../../data/integration";
import type { UpdateReportSummary } from "../../../data/update_report";
import {
  fetchUpdateReports,
  findCoreUpdateEntityId,
  UPDATE_REPORT_PENDING_REFRESH_INTERVAL,
  updateReportPath,
} from "../../../data/update_report";
import type { UpdateEntity } from "../../../data/update";
import {
  checkForEntityUpdates,
  filterUpdateEntities,
  filterUpdateEntitiesParameterized,
  installUpdates,
  isSystemUpdate,
  latestVersionIsSkipped,
  updateIsInstalling,
  UpdateEntityFeature,
} from "../../../data/update";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-subpage";
import { SubscribeMixin } from "../../../mixins/subscribe-mixin";
import type { HomeAssistant } from "../../../types";
import { showToast } from "../../../util/toast";
import "../dashboard/ha-config-updates";
import { showJoinBetaDialog } from "./updates/show-dialog-join-beta";

interface UpdateGroup {
  key: string;
  title: string;
  entities: UpdateEntity[];
  showUpdateButton: boolean;
}

const SYSTEM_KEY = "__system__";
const APPS_KEY = "__apps__";

@customElement("ha-config-section-updates")
class HaConfigSectionUpdates extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  @state() private _showSkipped = false;

  @state() private _backupState?: ManagerState;

  @state() private _supervisorInfo?: HassioSupervisorInfo;

  @state() private _entitySources?: EntitySources;

  @state() private _loadedIntegrationTitles = new Set<string>();

  // The newest report of the core update
  @state() private _coreReport?: {
    entityId: string;
    report: UpdateReportSummary;
  };

  private _reportRefreshTimeout?: number;

  // The router caches this page, so refetch whenever it is shown again
  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._loadCoreReport();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._reportRefreshTimeout);
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    if (isComponentLoaded(this.hass.config, "hassio")) {
      this._refreshSupervisorInfo();
    }

    this._loadEntitySources();
    this._loadCoreReport();
  }

  private async _loadCoreReport() {
    clearTimeout(this._reportRefreshTimeout);
    const entityId = findCoreUpdateEntityId(this.hass.states);
    if (!entityId) {
      return;
    }
    try {
      const [report] = await fetchUpdateReports(this.hass, entityId);
      this._coreReport = report ? { entityId, report } : undefined;
    } catch (_err) {
      // Non-fatal: keep the last known report and retry while it is pending
    }
    if (this._coreReport?.report.pending && this.isConnected) {
      this._reportRefreshTimeout = window.setTimeout(
        () => this._loadCoreReport(),
        UPDATE_REPORT_PENDING_REFRESH_INTERVAL
      );
    }
  }

  private async _loadEntitySources() {
    try {
      this._entitySources = await fetchEntitySourcesWithCache(
        this.hass.callWS,
        this.hass.states
      );
    } catch (_err) {
      // Non-fatal: grouping falls back to entity registry platform lookup.
    }
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (changedProps.has("hass")) {
      this._loadIntegrationTitles();
    }
  }

  private _collectUpdateDomains = memoizeOne(
    (states: HassEntityStates, entities: HomeAssistant["entities"]) => {
      const domains = new Set<string>();
      for (const entity of Object.values(states)) {
        if (!entity.entity_id.startsWith("update.")) continue;
        const platform = entities[entity.entity_id]?.platform;
        if (platform) {
          domains.add(platform);
        }
      }
      return domains;
    }
  );

  private async _loadIntegrationTitles() {
    const domains = this._collectUpdateDomains(
      this.hass.states,
      this.hass.entities
    );
    const toLoad: string[] = [];
    for (const domain of domains) {
      if (!this._loadedIntegrationTitles.has(domain)) {
        toLoad.push(domain);
      }
    }
    if (!toLoad.length) return;
    toLoad.forEach((d) => this._loadedIntegrationTitles.add(d));
    await this.hass.loadBackendTranslation("title", toLoad);
    this.requestUpdate();
  }

  protected hassSubscribe(): Promise<UnsubscribeFunc>[] {
    if (!this._watchesBackups()) {
      return [];
    }

    return [
      subscribeBackupEvents(this.hass, (event) => {
        this._backupState = event.manager_state;
      }).catch(() => {
        // Show the page anyway; a blocked update reports its own error.
        this._backupState = "idle";

        return () => undefined;
      }),
    ];
  }

  // The Supervisor only holds back the updates it manages.
  private _watchesBackups(): boolean {
    return (
      isComponentLoaded(this.hass.config, "backup") &&
      isComponentLoaded(this.hass.config, "hassio")
    );
  }

  private _backupStateLoading(): boolean {
    return this._backupState === undefined && this._watchesBackups();
  }

  private _backupInProgressAlert() {
    switch (this._backupState) {
      case "create_backup":
      case "receive_backup":
      case "restore_backup":
        return html`<ha-alert
          alert-type="info"
          .title=${this.hass.localize(
            `ui.panel.config.updates.backup_in_progress.title.${this._backupState}`
          )}
        >
          ${this.hass.localize(
            `ui.panel.config.updates.backup_in_progress.${this._backupState}`,
            {
              backups_link: html`<a href="/config/backup"
                >${this.hass.localize(
                  "ui.panel.config.updates.backup_in_progress.backups_link"
                )}</a
              >`,
            }
          )}
        </ha-alert>`;
      default:
        return undefined;
    }
  }

  protected render(): TemplateResult {
    const installableUpdates = this._filterInstallableUpdateEntities(
      this.hass.states,
      this.hass.formatEntityName
    );
    const notInstallableUpdates = this._filterNotInstallableUpdateEntities(
      this.hass.states,
      this.hass.formatEntityName,
      this._showSkipped
    );
    const skippedUpdates = this._filterSkippedUpdateEntities(
      this.hass.states,
      this.hass.formatEntityName,
      this._showSkipped
    );

    const groups = this._groupUpdates(
      installableUpdates,
      this._entitySources,
      this.hass.localize,
      this.hass.entities,
      this.hass.locale.language
    );

    const backupInProgressAlert = this._backupInProgressAlert();

    return html`
      <hass-subpage
        back-path="/config/system"
        .hass=${this.hass}
        .narrow=${this.narrow}
        .header=${this.hass.localize("ui.panel.config.updates.caption")}
      >
        <div slot="toolbar-icon">
          <ha-icon-button
            .label=${this.hass.localize(
              "ui.panel.config.updates.check_updates"
            )}
            .path=${mdiRefresh}
            @click=${this._checkUpdates}
          ></ha-icon-button>
          <ha-dropdown @wa-select=${this._handleOverflowAction}>
            <ha-icon-button
              slot="trigger"
              .label=${this.hass.localize("ui.common.menu")}
              .path=${mdiDotsVertical}
            ></ha-icon-button>

            <ha-dropdown-item
              type="checkbox"
              .checked=${this._showSkipped}
              value="show_skipped"
            >
              ${this.hass.localize("ui.panel.config.updates.show_skipped")}
            </ha-dropdown-item>
            ${
              this._supervisorInfo
                ? html`
                    <wa-divider></wa-divider>
                    <ha-dropdown-item
                      value="toggle_beta"
                      .disabled=${this._supervisorInfo.channel === "dev"}
                    >
                      <ha-svg-icon
                        .path=${
                          this._supervisorInfo.channel === "stable"
                            ? mdiLocationEnter
                            : mdiLocationExit
                        }
                        slot="icon"
                      ></ha-svg-icon>
                      ${this.hass.localize(
                        `ui.panel.config.updates.${this._supervisorInfo.channel === "stable" ? "join" : "leave"}_beta`
                      )}
                    </ha-dropdown-item>
                  `
                : nothing
            }
          </ha-dropdown>
        </div>
        ${
          this._backupStateLoading()
            ? html`
                <ha-fade-in class="loading" .delay=${1000}>
                  <ha-spinner></ha-spinner>
                </ha-fade-in>
              `
            : html`
                <div class="content">
                  ${
                    backupInProgressAlert &&
                    groups.some(
                      (group) =>
                        group.key === APPS_KEY || group.key === SYSTEM_KEY
                    )
                      ? backupInProgressAlert
                      : nothing
                  }
                  ${groups.map(
                    (group) => html`
                      <ha-card outlined>
                        <div class="card-content">
                          <div class="card-header">
                            <div class="title" role="heading" aria-level="2">
                              ${group.title}
                            </div>
                            ${
                              group.showUpdateButton
                                ? html`
                                    <ha-button
                                      appearance="plain"
                                      size="s"
                                      .group=${group}
                                      .disabled=${
                                        (!!backupInProgressAlert &&
                                          group.key === APPS_KEY) ||
                                        group.entities.every((entity) =>
                                          updateIsInstalling(entity)
                                        )
                                      }
                                      @click=${this._updateGroup}
                                    >
                                      ${this.hass.localize(
                                        group.entities.length > 1
                                          ? "ui.panel.config.updates.update_all"
                                          : "ui.common.update"
                                      )}
                                    </ha-button>
                                  `
                                : nothing
                            }
                          </div>
                          <ha-config-updates
                            .narrow=${this.narrow}
                            .updateEntities=${group.entities}
                            showAll
                          ></ha-config-updates>
                        </div>
                      </ha-card>
                    `
                  )}
                  ${
                    skippedUpdates.length
                      ? html`
                          <ha-card outlined>
                            <div class="card-content">
                              <div class="card-header">
                                <div
                                  class="title"
                                  role="heading"
                                  aria-level="2"
                                >
                                  ${this.hass.localize(
                                    "ui.panel.config.updates.title_skipped",
                                    {
                                      count: skippedUpdates.length,
                                    }
                                  )}
                                </div>
                              </div>
                              <ha-config-updates
                                .narrow=${this.narrow}
                                .updateEntities=${skippedUpdates}
                                showAll
                              ></ha-config-updates>
                            </div>
                          </ha-card>
                        `
                      : nothing
                  }
                  ${
                    notInstallableUpdates.length
                      ? html`
                          <ha-card outlined>
                            <div class="card-content">
                              <div class="card-header">
                                <div
                                  class="title"
                                  role="heading"
                                  aria-level="2"
                                >
                                  ${this.hass.localize(
                                    "ui.panel.config.updates.title_not_installable",
                                    {
                                      count: notInstallableUpdates.length,
                                    }
                                  )}
                                </div>
                              </div>
                              <ha-config-updates
                                .narrow=${this.narrow}
                                .updateEntities=${notInstallableUpdates}
                                showAll
                              ></ha-config-updates>
                            </div>
                          </ha-card>
                        `
                      : nothing
                  }
                  ${
                    groups.length +
                    notInstallableUpdates.length +
                    skippedUpdates.length
                      ? nothing
                      : html`
                          <ha-card outlined>
                            <div class="no-updates">
                              ${this.hass.localize(
                                "ui.panel.config.updates.no_updates"
                              )}
                            </div>
                          </ha-card>
                        `
                  }
                  ${this._renderRecentlyInstalled()}
                </div>
              `
        }
      </hass-subpage>
    `;
  }

  private _renderRecentlyInstalled() {
    if (!this._coreReport) {
      return nothing;
    }
    const { entityId, report } = this._coreReport;
    const stateObj = this.hass.states[entityId] as UpdateEntity | undefined;
    return html`
      <ha-card
        outlined
        .header=${this.hass.localize("ui.panel.config.updates.installed.title")}
      >
        <ha-list-base>
          <ha-list-item-button href=${updateReportPath(entityId, report.id)}>
            ${
              stateObj
                ? html`<state-badge
                    slot="start"
                    .stateObj=${stateObj}
                  ></state-badge>`
                : nothing
            }
            <span slot="headline">
              ${this.hass.localize(
                "ui.panel.config.updates.installed.what_changed",
                { version: report.to_version }
              )}
            </span>
            <span
              slot="supporting-text"
              class=${report.severity ? `attention ${report.severity}` : ""}
            >
              ${
                report.severity
                  ? this.hass.localize(
                      "ui.panel.config.updates.attention.repairs",
                      { count: report.issues }
                    )
                  : report.pending
                    ? this.hass.localize(
                        "ui.panel.config.updates.attention.pending"
                      )
                    : this.hass.localize(
                        "ui.panel.config.updates.attention.none"
                      )
              }
            </span>
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>
        </ha-list-base>
      </ha-card>
    `;
  }

  private async _refreshSupervisorInfo() {
    this._supervisorInfo = await fetchHassioSupervisorInfo(this.hass);
  }

  private _handleOverflowAction(ev: HaDropdownSelectEvent): void {
    if (ev.detail.item.value === "toggle_beta") {
      if (this._supervisorInfo!.channel === "stable") {
        showJoinBetaDialog(this, {
          join: () => this._setChannel("beta"),
        });
      } else {
        this._setChannel("stable");
      }
    } else if (ev.detail.item.value === "show_skipped") {
      this._showSkipped = !this._showSkipped;
    }
  }

  private async _setChannel(
    channel: SupervisorOptions["channel"]
  ): Promise<void> {
    try {
      await setSupervisorOption(this.hass, {
        channel,
      });
      await reloadSupervisor(this.hass);
      await this._refreshSupervisorInfo();
    } catch (err: any) {
      showAlertDialog(this, {
        text: extractApiErrorMessage(err),
      });
    }
  }

  private async _checkUpdates(): Promise<void> {
    checkForEntityUpdates(this, this.hass);
  }

  private async _updateGroup(ev: Event) {
    const group = (ev.currentTarget as any).group as UpdateGroup;
    const entityIds = group.entities
      .filter((entity) => !updateIsInstalling(entity))
      .map((entity) => entity.entity_id);
    if (!entityIds.length) {
      return;
    }
    try {
      await installUpdates(this.hass, entityIds, false);
    } catch (err: any) {
      let message = extractApiErrorMessage(err);
      // The backend error embeds the raw entity_id; swap in the update's name.
      for (const entityId of entityIds) {
        const stateObj = this.hass.states[entityId] as UpdateEntity | undefined;
        if (stateObj && message.includes(entityId)) {
          message = message.replaceAll(
            entityId,
            stateObj.attributes.title ||
              this.hass.formatEntityName(stateObj) ||
              entityId
          );
        }
      }
      showToast(this, { message, duration: 10000, dismissable: true });
    }
  }

  private _filterInstallableUpdateEntities = memoizeOne(
    (
      entities: HassEntityStates,
      formatEntityName: HomeAssistant["formatEntityName"]
    ) =>
      filterUpdateEntitiesParameterized(
        entities,
        formatEntityName,
        false,
        false
      )
  );

  private _filterNotInstallableUpdateEntities = memoizeOne(
    (
      entities: HassEntityStates,
      formatEntityName: HomeAssistant["formatEntityName"],
      showSkipped: boolean
    ) =>
      filterUpdateEntitiesParameterized(
        entities,
        formatEntityName,
        showSkipped,
        true
      )
  );

  private _filterSkippedUpdateEntities = memoizeOne(
    (
      entities: HassEntityStates,
      formatEntityName: HomeAssistant["formatEntityName"],
      showSkipped: boolean
    ): UpdateEntity[] => {
      if (!showSkipped) {
        return [];
      }
      return filterUpdateEntities(entities, formatEntityName).filter(
        (entity) =>
          latestVersionIsSkipped(entity) &&
          supportsFeature(entity, UpdateEntityFeature.INSTALL)
      );
    }
  );

  private _groupUpdates = memoizeOne(
    (
      entities: UpdateEntity[],
      entitySources: EntitySources | undefined,
      localize: HomeAssistant["localize"],
      entityRegistry: HomeAssistant["entities"],
      language: string
    ): UpdateGroup[] => {
      if (!entities.length) {
        return [];
      }

      const systemEntities: UpdateEntity[] = [];
      const appEntities: UpdateEntity[] = [];
      const byDomain = new Map<string, UpdateEntity[]>();

      for (const entity of entities) {
        if (isSystemUpdate(entity)) {
          systemEntities.push(entity);
          continue;
        }
        const domain =
          entitySources?.[entity.entity_id]?.domain ??
          entityRegistry[entity.entity_id]?.platform ??
          "unknown";
        if (domain === "hassio") {
          appEntities.push(entity);
          continue;
        }
        if (!byDomain.has(domain)) {
          byDomain.set(domain, []);
        }
        byDomain.get(domain)!.push(entity);
      }

      const integrationGroups: UpdateGroup[] = [];
      byDomain.forEach((entries, domain) => {
        integrationGroups.push({
          key: domain,
          title: domainToName(localize, domain),
          entities: entries,
          showUpdateButton: true,
        });
      });

      integrationGroups.sort((a, b) =>
        caseInsensitiveStringCompare(a.title, b.title, language)
      );

      const groups: UpdateGroup[] = [];

      if (systemEntities.length) {
        groups.push({
          key: SYSTEM_KEY,
          title: localize("ui.panel.config.updates.group_system"),
          entities: systemEntities,
          showUpdateButton: false,
        });
      }

      groups.push(...integrationGroups);

      if (appEntities.length) {
        groups.push({
          key: APPS_KEY,
          title: localize("ui.panel.config.updates.group_apps"),
          entities: appEntities,
          showUpdateButton: true,
        });
      }

      return groups;
    }
  );

  static styles = css`
    .content {
      padding: 28px var(--ha-content-gutter) 0;
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
    }
    ha-card {
      height: 100%;
      justify-content: space-between;
      flex-direction: column;
      display: flex;
      margin-bottom: max(24px, var(--safe-area-inset-bottom));
    }
    ha-config-updates {
      margin-bottom: 8px;
    }
    ha-alert {
      display: block;
      margin-bottom: var(--ha-space-6);
    }
    .loading {
      display: flex;
      justify-content: center;
      padding: var(--ha-space-8) 0;
    }

    .card-content {
      display: flex;
      justify-content: space-between;
      flex-direction: column;
      padding: 0;
    }

    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--ha-space-2);
      padding: var(--ha-space-4) var(--ha-space-2) 0 var(--ha-space-4);
    }

    .title {
      font-size: var(--ha-font-size-l);
    }

    ha-card ha-icon-next {
      color: var(--secondary-text-color);
    }
    .attention.error {
      color: var(--error-color);
    }
    .attention.warning {
      color: var(--warning-color);
    }
    .no-updates {
      padding: 16px;
    }
    li[divider] {
      border-bottom-color: var(--divider-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-section-updates": HaConfigSectionUpdates;
  }
}
