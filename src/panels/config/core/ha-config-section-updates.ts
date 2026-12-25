import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiDotsVertical,
  mdiLocationEnter,
  mdiLocationExit,
  mdiRefresh,
} from "@mdi/js";
import type {
  Connection,
  HassConfig,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { TemplateResult, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../common/decorators/consume-context-entry";
import { computeDomain } from "../../../common/entity/compute_domain";
import { supportsFeature } from "../../../common/entity/supports-feature";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import "../../../components/animation/ha-fade-in";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-spinner";
import type { ManagerState } from "../../../data/backup_manager";
import { subscribeBackupEvents } from "../../../data/backup_manager";
import {
  apiContext,
  configContext,
  connectionContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../../data/context";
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
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  Route,
} from "../../../types";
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
class HaConfigSectionUpdates extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route?: Route;

  @state() private _showSkipped = false;

  @state() private _backupState?: ManagerState;

  @state() private _supervisorInfo?: HassioSupervisorInfo;

  @state() private _entitySources?: EntitySources;

  @state() private _loadedIntegrationTitles = new Set<string>();

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _hassConfig?: HassConfig;

  private _allStates: HassEntityStates = {};

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: HaConfigSectionUpdates, states) {
      this._allStates = states ?? {};
      const updates: HassEntityStates = {};
      for (const [entityId, stateObj] of Object.entries(this._allStates)) {
        if (computeDomain(entityId) === "update") {
          updates[entityId] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._updateStates, updates);
    },
  })
  private _updateStates: HassEntityStates = {};

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: HomeAssistant["entities"];

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: (value) => value?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _backupEventsUnsub?: Promise<UnsubscribeFunc>;

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribeBackupEvents();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribeBackupEvents();
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    if (this._hassConfig && isComponentLoaded(this._hassConfig, "hassio")) {
      this._refreshSupervisorInfo();
    }

    this._loadEntitySources();
  }

  private async _loadEntitySources() {
    try {
      this._entitySources = await fetchEntitySourcesWithCache(
        this._api.callWS,
        this._allStates
      );
    } catch (_err) {
      // Non-fatal: grouping falls back to entity registry platform lookup.
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_updateStates") || changedProps.has("_entities")) {
      this._loadIntegrationTitles();
    }
    if (changedProps.has("_connection")) {
      this._unsubscribeBackupEvents();
    }
    this._subscribeBackupEvents();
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
      this._updateStates,
      this._entities
    );
    const toLoad: string[] = [];
    for (const domain of domains) {
      if (!this._loadedIntegrationTitles.has(domain)) {
        toLoad.push(domain);
      }
    }
    if (!toLoad.length) return;
    toLoad.forEach((d) => this._loadedIntegrationTitles.add(d));
    await this._i18n.loadBackendTranslation("title", toLoad);
    this.requestUpdate();
  }

  private _subscribeBackupEvents(): void {
    if (
      this._backupEventsUnsub ||
      !this._connection ||
      !this.isConnected ||
      !this._watchesBackups()
    ) {
      return;
    }

    this._backupEventsUnsub = subscribeBackupEvents(
      this._connection,
      (event) => {
        this._backupState = event.manager_state;
      }
    ).catch(() => {
      // Show the page anyway; a blocked update reports its own error.
      this._backupState = "idle";

      return () => undefined;
    });
  }

  private _unsubscribeBackupEvents(): void {
    this._backupEventsUnsub?.then((unsub) => unsub());
    this._backupEventsUnsub = undefined;
  }

  // The Supervisor only holds back the updates it manages.
  private _watchesBackups(): boolean {
    return (
      !!this._hassConfig &&
      isComponentLoaded(this._hassConfig, "backup") &&
      isComponentLoaded(this._hassConfig, "hassio")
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
          .title=${this._i18n.localize(
            `ui.panel.config.updates.backup_in_progress.title.${this._backupState}`
          )}
        >
          ${this._i18n.localize(
            `ui.panel.config.updates.backup_in_progress.${this._backupState}`,
            {
              backups_link: html`<a href="/config/backup"
                >${this._i18n.localize(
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

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("route") && this._upgradeCheckPage) {
      import("./updates/ha-config-upgrade-check-page");
    }
  }

  private get _upgradeCheckPage(): boolean {
    return this.route?.path === "/upgrade-check";
  }

  protected render(): TemplateResult {
    if (this._upgradeCheckPage) {
      return html`<ha-config-upgrade-check-page
        .narrow=${this.narrow}
      ></ha-config-upgrade-check-page>`;
    }
    const installableUpdates = this._filterInstallableUpdateEntities(
      this._updateStates,
      this._formatEntityName
    );
    const notInstallableUpdates = this._filterNotInstallableUpdateEntities(
      this._updateStates,
      this._formatEntityName,
      this._showSkipped
    );
    const skippedUpdates = this._filterSkippedUpdateEntities(
      this._updateStates,
      this._formatEntityName,
      this._showSkipped
    );

    const groups = this._groupUpdates(
      installableUpdates,
      this._entitySources,
      this._i18n.localize,
      this._entities,
      this._i18n.locale.language
    );

    const backupInProgressAlert = this._backupInProgressAlert();

    return html`
      <hass-subpage
        back-path="/config/system"
        .narrow=${this.narrow}
        .header=${this._i18n.localize("ui.panel.config.updates.caption")}
      >
        <div slot="toolbar-icon">
          <ha-icon-button
            .label=${this._i18n.localize(
              "ui.panel.config.updates.check_updates"
            )}
            .path=${mdiRefresh}
            @click=${this._checkUpdates}
          ></ha-icon-button>
          <ha-dropdown @wa-select=${this._handleOverflowAction}>
            <ha-icon-button
              slot="trigger"
              .label=${this._i18n.localize("ui.common.menu")}
              .path=${mdiDotsVertical}
            ></ha-icon-button>

            <ha-dropdown-item
              type="checkbox"
              .checked=${this._showSkipped}
              value="show_skipped"
            >
              ${this._i18n.localize("ui.panel.config.updates.show_skipped")}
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
                      ${this._i18n.localize(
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
                                      ${this._i18n.localize(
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
                                  ${this._i18n.localize(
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
                                  ${this._i18n.localize(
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
                              ${this._i18n.localize(
                                "ui.panel.config.updates.no_updates"
                              )}
                            </div>
                          </ha-card>
                        `
                  }
                </div>
              `
        }
      </hass-subpage>
    `;
  }

  private async _refreshSupervisorInfo() {
    this._supervisorInfo = await fetchHassioSupervisorInfo(this._api.callWS);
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
      await setSupervisorOption(this._api.callWS, {
        channel,
      });
      await reloadSupervisor(this._api.callWS);
      await this._refreshSupervisorInfo();
    } catch (err: any) {
      showAlertDialog(this, {
        text: extractApiErrorMessage(err, this._i18n.localize),
      });
    }
  }

  private async _checkUpdates(): Promise<void> {
    if (!this._connection) {
      return;
    }
    checkForEntityUpdates(
      this,
      this._updateStates,
      this._i18n.localize,
      this._connection,
      this._api.callService
    );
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
      await installUpdates(this._api.callService, entityIds, false);
    } catch (err: any) {
      let message = extractApiErrorMessage(err, this._i18n.localize);
      // The backend error embeds the raw entity_id; swap in the update's name.
      for (const entityId of entityIds) {
        const stateObj = this._updateStates[entityId] as
          UpdateEntity | undefined;
        if (stateObj && message.includes(entityId)) {
          message = message.replaceAll(
            entityId,
            stateObj.attributes.title ||
              this._formatEntityName(stateObj) ||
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
