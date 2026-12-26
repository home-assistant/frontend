import {
  mdiDelete,
  mdiDotsVertical,
  mdiDownload,
  mdiHarddisk,
  mdiNas,
  mdiPlus,
  mdiUpload,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { QueryParamsController } from "../../../common/controllers/query-params-controller";
import { relativeTime } from "../../../common/datetime/relative_time";
import { consume } from "../../../common/decorators/consume";
import { storage } from "../../../common/decorators/storage";
import { fireEvent, type HASSDomEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import { navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import {
  BACKUP_LOCATIONS_FILTER,
  BACKUP_TYPE_FILTER,
  backupsFilterQueryParamConfig,
  backupsFilterQueryParams,
  backupsFilterQueryString,
  backupsLinkFromUrl,
} from "../../../common/url/backups-query-params";
import type {
  DataTableColumnContainer,
  DataTableRowData,
  RowClickedEvent,
  SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type {
  HaDropdown,
  HaDropdownSelectEvent,
} from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-filter-states";
import "../../../components/ha-icon";
import "../../../components/ha-icon-next";
import "../../../components/ha-spinner";
import "../../../components/ha-svg-icon";
import type {
  BackupAgent,
  BackupConfig,
  BackupContent,
} from "../../../data/backup";
import {
  compareAgents,
  computeBackupAgentName,
  computeBackupSize,
  computeBackupType,
  deleteBackup,
  generateBackup,
  generateBackupWithAutomaticSettings,
  getBackupTypes,
  isLocalAgent,
  isNetworkMountAgent,
} from "../../../data/backup";
import type { ManagerStateEvent } from "../../../data/backup_manager";
import type { CloudStatus } from "../../../data/cloud";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import type {
  DataTableFiltersValue,
  DataTableFiltersValues,
} from "../../../data/data_table_filters";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import type { FrontendLocaleData } from "../../../data/translation";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  Route,
} from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import { bytesToString } from "../../../util/bytes-to-string";
import { showGenerateBackupDialog } from "./dialogs/show-dialog-generate-backup";
import { showNewBackupDialog } from "./dialogs/show-dialog-new-backup";
import { showUploadBackupDialog } from "./dialogs/show-dialog-upload-backup";
import { downloadBackup } from "./helper/download_backup";
import { renderAddShortcutTooltip } from "../../../mixins/keyboard-shortcut-mixin";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";

interface BackupRow extends DataTableRowData, BackupContent {
  formatted_type: string;
  size: number;
  agent_ids: string[];
}

@customElement("ha-config-backup-backups")
class HaConfigBackupBackups extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public manager!: ManagerStateEvent;

  @property({ attribute: false }) public backups: BackupContent[] = [];

  @property({ attribute: false }) public config?: BackupConfig;

  @property({ attribute: false }) public agents: BackupAgent[] = [];

  @state() private _selected: string[] = [];

  @state()
  private _filters: DataTableFiltersValues = {};

  @storage({
    storage: "sessionStorage",
    key: "backups-table-filters",
    state: false,
    subscribe: false,
  })
  private _storageFilters: DataTableFiltersValues = {};

  private _tableSettings = new DataTableSettingsController(
    this,
    { grouping: "backups-table-grouping" },
    { defaultGrouping: "formatted_type" }
  );

  @storage({
    key: "backups-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed: string[] = [];

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  @query("#overflow-menu") private _overflowMenu?: HaDropdown;

  private _openingOverflow = false;

  private _overflowBackup?: BackupRow;

  // The filters are kept in the URL by the page, the search, sorting and
  // grouping by the table
  private _filterParams = new QueryParamsController(
    this,
    backupsFilterQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyLink(),
    }
  );

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (!this.hasUpdated) {
      this._filters = this._storageFilters;
      this._applyLink();
    }
  }

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      locale: FrontendLocaleData,
      maxDisplayedAgents: number,
      agents: BackupAgent[],
      darkMode: boolean | undefined,
      hassUrl: string
    ): DataTableColumnContainer<BackupRow> => ({
      name: {
        title: localize("ui.panel.config.backup.name"),
        main: true,
        sortable: true,
        filterable: true,
        flex: 3,
      },
      size: {
        title: localize("ui.panel.config.backup.size"),
        filterable: true,
        sortable: true,
        template: (backup) => bytesToString(backup.size),
      },
      date: {
        title: localize("ui.panel.config.backup.created"),
        direction: "desc",
        filterable: true,
        sortable: true,
        template: (backup) => relativeTime(new Date(backup.date), locale),
      },
      formatted_type: {
        title: localize("ui.panel.config.backup.backup_type"),
        filterable: true,
        sortable: true,
        groupable: true,
        urlName: "type",
      },
      locations: {
        title: localize("ui.panel.config.backup.locations"),
        showNarrow: true,
        // 24 icon size, 4 gap, 16 left and right padding
        minWidth: `${maxDisplayedAgents * 24 + (maxDisplayedAgents - 1) * 4 + 32}px`,
        template: (backup) => {
          const agentIds = backup.agent_ids;
          const displayedAgentIds =
            agentIds.length > maxDisplayedAgents
              ? [...agentIds].splice(0, maxDisplayedAgents - 1)
              : agentIds;
          const agentsMore = Math.max(
            agentIds.length - displayedAgentIds.length,
            0
          );
          return html`
            <div style="display: flex; gap: var(--ha-space-1);">
              ${displayedAgentIds.map((agentId) => {
                const name = computeBackupAgentName(localize, agentId, agents);
                if (isLocalAgent(agentId)) {
                  return html`
                    <ha-svg-icon
                      .path=${mdiHarddisk}
                      title=${name}
                      style="flex-shrink: 0;"
                    ></ha-svg-icon>
                  `;
                }
                if (isNetworkMountAgent(agentId)) {
                  return html`
                    <ha-svg-icon
                      .path=${mdiNas}
                      title=${name}
                      style="flex-shrink: 0;"
                    ></ha-svg-icon>
                  `;
                }
                const domain = computeDomain(agentId);
                return html`
                  <img
                    title=${name}
                    .src=${brandsUrl(
                      {
                        domain,
                        type: "icon",
                        darkOptimized: darkMode,
                      },
                      hassUrl
                    )}
                    height="24"
                    crossorigin="anonymous"
                    referrerpolicy="no-referrer"
                    alt=${name}
                    slot="graphic"
                    style="flex-shrink: 0;"
                  />
                `;
              })}
              ${
                agentsMore
                  ? html`
                      <span
                        style="display: flex; align-items: center; font-size: var(--ha-font-size-m);"
                      >
                        +${agentsMore}
                      </span>
                    `
                  : nothing
              }
            </div>
          `;
        },
      },
      actions: {
        lastFixed: true,
        title: "",
        label: localize("ui.panel.config.generic.headers.actions"),
        showNarrow: true,
        type: "overflow-menu",
        template: (backup) => html`
          <ha-icon-button
            .backup=${backup}
            .label=${localize("ui.common.overflow_menu")}
            .path=${mdiDotsVertical}
            @click=${this._toggleOverflowMenu}
          ></ha-icon-button>
        `,
      },
    })
  );

  private _groupOrder = memoizeOne(
    (
      activeGrouping: string | undefined,
      localize: LocalizeFunc,
      isHassio: boolean
    ) =>
      activeGrouping === "formatted_type"
        ? getBackupTypes(isHassio).map((type) =>
            localize(`ui.panel.config.backup.type.${type}`)
          )
        : undefined
  );

  private _toggleOverflowMenu = (ev) => {
    if (!this._overflowMenu) {
      return;
    }

    if (this._overflowMenu.anchorElement === ev.target) {
      this._overflowMenu.anchorElement = undefined;
      return;
    }
    this._openingOverflow = true;
    this._overflowMenu.anchorElement = ev.target;
    this._overflowBackup = ev.target.backup;
    this._overflowMenu.open = true;
  };

  private _overflowMenuOpened = () => {
    this._openingOverflow = false;
  };

  private _overflowMenuClosed = () => {
    // changing the anchorElement triggers a close event, ignore it
    if (this._openingOverflow || !this._overflowMenu) {
      return;
    }

    this._overflowMenu.anchorElement = undefined;
  };

  private _handleCollapseChanged(ev: CustomEvent) {
    this._activeCollapsed = ev.detail.value;
  }

  private _handleSelectionChanged(
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void {
    this._selected = ev.detail.value;
  }

  private _data = memoizeOne(
    (
      backups: BackupContent[],
      filters: DataTableFiltersValues,
      localize: LocalizeFunc,
      isHassio: boolean
    ): BackupRow[] => {
      const typeFilter = filters[BACKUP_TYPE_FILTER];
      const locationFilter = filters[BACKUP_LOCATIONS_FILTER];

      let filteredBackups = backups;

      if (Array.isArray(typeFilter) && typeFilter.length) {
        filteredBackups = filteredBackups.filter((backup) => {
          const type = computeBackupType(backup, isHassio);
          return typeFilter.includes(type);
        });
      }

      if (Array.isArray(locationFilter) && locationFilter.length) {
        filteredBackups = filteredBackups.filter((backup) =>
          Object.keys(backup.agents).some((agentId) =>
            locationFilter.includes(agentId)
          )
        );
      }
      return filteredBackups.map((backup) => {
        const type = computeBackupType(backup, isHassio);
        const agentIds = Object.keys(backup.agents);
        return {
          ...backup,
          size: computeBackupSize(backup),
          agent_ids: agentIds.sort(compareAgents),
          formatted_type: localize(`ui.panel.config.backup.type.${type}`),
        };
      });
    }
  );

  private _maxAgents = memoizeOne((data: BackupRow[]): number =>
    Math.max(1, ...data.map((row) => row.agent_ids.length))
  );

  private _locations = memoizeOne(
    (
      localize: LocalizeFunc,
      agents: BackupAgent[],
      backups: BackupContent[]
    ) => {
      const agentIds = new Set(agents.map((agent) => agent.agent_id));
      backups.forEach((backup) => {
        Object.keys(backup.agents).forEach((agentId) => agentIds.add(agentId));
      });

      return Array.from(agentIds)
        .sort(compareAgents)
        .map((agentId) => ({
          value: agentId,
          label: computeBackupAgentName(localize, agentId, agents),
        }));
    }
  );

  protected render(): TemplateResult {
    const backupInProgress =
      "state" in this.manager && this.manager.state === "in_progress";
    const localize = this._i18n.localize;
    const isHassio = isComponentLoaded(this._hassConfig.config, "hassio");
    const data = this._data(this.backups, this._filters, localize, isHassio);
    const maxDisplayedAgents = Math.min(
      this._maxAgents(data),
      this.narrow ? 3 : 5
    );

    return html`
      <hass-tabs-subpage-data-table
        has-fab
        .tabs=${[
          {
            name: localize("ui.panel.config.backup.backups.header"),
            path: `/config/backup/list`,
          },
        ]}
        .narrow=${this.narrow}
        back-path="/config/backup/overview"
        clickable
        id="backup_id"
        has-filters
        .filters=${
          Object.values(this._filters).filter((filter) =>
            Array.isArray(filter)
              ? filter.length
              : filter &&
                Object.values(filter).some((val) =>
                  Array.isArray(val) ? val.length : val
                )
          ).length
        }
        selectable
        .selected=${this._selected.length}
        .initialGroupColumn=${this._tableSettings.grouping}
        .initialCollapsedGroups=${this._activeCollapsed}
        .groupOrder=${this._groupOrder(
          this._tableSettings.grouping,
          localize,
          isHassio
        )}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        @selection-changed=${this._handleSelectionChanged}
        @clear-filter=${this._clearFilter}
        .route=${this.route}
        sync-url
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        @row-click=${this._showBackupDetails}
        .columns=${this._columns(
          localize,
          this._i18n.locale,
          maxDisplayedAgents,
          this.agents,
          this._darkMode,
          this._hassConfig.auth.data.hassUrl
        )}
        .data=${data}
        .noDataText=${localize("ui.panel.config.backup.no_backups")}
        .searchLabel=${localize("ui.panel.config.backup.picker.search")}
      >
        <div slot="toolbar-icon">
          <ha-dropdown
            @wa-select=${this._handleDropdownSelect}
            placement="bottom-end"
          >
            <ha-icon-button
              slot="trigger"
              .label=${localize("ui.common.menu")}
              .path=${mdiDotsVertical}
            ></ha-icon-button>
            <ha-dropdown-item value="upload_backup">
              <ha-svg-icon slot="icon" .path=${mdiUpload}></ha-svg-icon>
              ${localize("ui.panel.config.backup.backups.menu.upload_backup")}
            </ha-dropdown-item>
          </ha-dropdown>
        </div>

        <div slot="selection-bar">
          ${
            !this.narrow
              ? html`
                  <ha-button
                    appearance="plain"
                    @click=${this._deleteSelected}
                    variant="danger"
                  >
                    ${localize(
                      "ui.panel.config.backup.backups.delete_selected"
                    )}
                  </ha-button>
                `
              : html`
                  <ha-icon-button
                    .label=${localize(
                      "ui.panel.config.backup.backups.delete_selected"
                    )}
                    .path=${mdiDelete}
                    class="warning"
                    @click=${this._deleteSelected}
                  ></ha-icon-button>
                `
          }
        </div>

        <ha-filter-states
          .label=${localize("ui.panel.config.backup.backup_type")}
          .value=${this._filters[BACKUP_TYPE_FILTER]}
          .states=${this._states(localize, isHassio)}
          @data-table-filter-changed=${this._typeFilterChanged}
          slot="filter-pane"
          .narrow=${this.narrow}
        ></ha-filter-states>
        <ha-filter-states
          .label=${localize("ui.panel.config.backup.locations")}
          .value=${this._filters[BACKUP_LOCATIONS_FILTER]}
          .states=${this._locations(localize, this.agents, this.backups)}
          @data-table-filter-changed=${this._locationsFilterChanged}
          slot="filter-pane"
          .narrow=${this.narrow}
        ></ha-filter-states>
        ${
          !this._needsOnboarding
            ? html`
                <ha-button
                  slot="fab"
                  id="fab"
                  size="l"
                  ?disabled=${backupInProgress}
                  @click=${this._newBackup}
                >
                  ${
                    backupInProgress
                      ? html`<div slot="start" class="loading">
                          <ha-spinner .size=${"small"}></ha-spinner>
                        </div>`
                      : html`<ha-svg-icon
                          slot="start"
                          .path=${mdiPlus}
                        ></ha-svg-icon>`
                  }
                  ${localize("ui.panel.config.backup.backups.new_backup")}
                </ha-button>
                ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
              `
            : nothing
        }
      </hass-tabs-subpage-data-table>
      <ha-dropdown
        id="overflow-menu"
        @wa-select=${this._handleOverflowAction}
        @wa-after-show=${this._overflowMenuOpened}
        @wa-after-hide=${this._overflowMenuClosed}
      >
        <ha-dropdown-item value="download">
          <ha-svg-icon slot="icon" .path=${mdiDownload}></ha-svg-icon>
          ${localize("ui.common.download")}
        </ha-dropdown-item>
        <ha-dropdown-item variant="danger" value="delete">
          <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
          ${localize("ui.common.delete")}
        </ha-dropdown-item>
      </ha-dropdown>
    `;
  }

  private _states = memoizeOne((localize: LocalizeFunc, isHassio: boolean) =>
    getBackupTypes(isHassio).map((type) => ({
      value: type,
      label: localize(`ui.panel.config.backup.type.${type}`),
    }))
  );

  private _typeFilterChanged(ev) {
    this._filterChanged(BACKUP_TYPE_FILTER, ev.detail.value);
  }

  private _locationsFilterChanged(ev) {
    this._filterChanged(BACKUP_LOCATIONS_FILTER, ev.detail.value);
  }

  private _filterChanged(type: string, value: DataTableFiltersValue) {
    const filters = { ...this._filters, [type]: value };

    // Only a change to what the URL holds is the user's, so a link isn't stored
    if (
      backupsFilterQueryString(filters) !==
      backupsFilterQueryString(this._filters)
    ) {
      this._storageFilters = { ...this._storageFilters, [type]: value };
    }

    this._filters = filters;
    this._writeFilters();
  }

  private _clearFilter() {
    this._filters = {};
    this._storageFilters = {};
    this._writeFilters();
  }

  // Links, like the ones on the backups overview, say in the URL what to show.
  // The router keeps the page open, so a link can land on it.
  private _applyLink() {
    const searchParams = this._filterParams.searchParams();
    const link = searchParams ? backupsLinkFromUrl(searchParams) : undefined;

    // Shown, but not stored as the user's choice
    if (link) {
      this._tableSettings.showSearch(link.search);
      this._filters = link.filters;
    } else if (searchParams?.toString() === "") {
      // Opened again without params, like from the sidebar. Written once the
      // table has seen the URL without params, so it restores what it stored
      this._filters = this._storageFilters;
      queueMicrotask(() => this._writeFilters());

      return;
    }

    this._writeFilters();
  }

  private _writeFilters() {
    this._filterParams.write(backupsFilterQueryParams(this._filters));
  }

  private get _needsOnboarding() {
    return !this.config?.automatic_backups_configured;
  }

  private _uploadBackup = async () => {
    await showUploadBackupDialog(this, {});
  };

  private async _newBackup(): Promise<void> {
    const config = this.config!;

    const type = await showNewBackupDialog(this, { config });

    if (!type) {
      return;
    }

    if (type === "manual") {
      const params = await showGenerateBackupDialog(this, {
        cloudStatus: this.cloudStatus,
      });

      if (!params) {
        return;
      }

      await generateBackup(this._api.callWS, params);
      fireEvent(this, "ha-refresh-backup-info");
      return;
    }
    if (type === "automatic") {
      await generateBackupWithAutomaticSettings(this._api.callWS);
      fireEvent(this, "ha-refresh-backup-info");
    }
  }

  private _showBackupDetails(ev: CustomEvent): void {
    const id = (ev.detail as RowClickedEvent).id;
    navigate(`/config/backup/details/${id}`);
  }

  private _handleOverflowAction = (ev: HaDropdownSelectEvent) => {
    const action = ev.detail.item.value;

    if (action === "download") {
      this._downloadBackup();
      return;
    }

    if (action === "delete") {
      this._deleteBackup();
    }
  };

  private _downloadBackup = async (): Promise<void> => {
    const backup = this._overflowBackup;
    if (!backup) {
      return;
    }
    downloadBackup(
      this._api.callWS,
      this._i18n.localize,
      this,
      backup,
      this.config
    );
  };

  private _deleteBackup = async (): Promise<void> => {
    const backup = this._overflowBackup;
    if (!backup) {
      return;
    }

    const confirm = await showConfirmationDialog(this, {
      title: this._i18n.localize("ui.panel.config.backup.dialogs.delete.title"),
      text: this._i18n.localize("ui.panel.config.backup.dialogs.delete.text"),
      confirmText: this._i18n.localize("ui.common.delete"),
      destructive: true,
    });

    if (!confirm) {
      return;
    }

    try {
      await deleteBackup(this._api.callWS, backup.backup_id);
      if (this._selected.includes(backup.backup_id)) {
        this._selected = this._selected.filter((id) => id !== backup.backup_id);
      }
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.backup.dialogs.delete.failed"
        ),
        text: extractApiErrorMessage(err, this._i18n.localize),
      });
      return;
    }
    fireEvent(this, "ha-refresh-backup-info");
  };

  private async _deleteSelected() {
    const confirm = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.backup.dialogs.delete_selected.title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.backup.dialogs.delete_selected.text"
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      destructive: true,
    });

    if (!confirm) {
      return;
    }

    try {
      await Promise.all(
        this._selected.map((slug) => deleteBackup(this._api.callWS, slug))
      );
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.backup.dialogs.delete_selected.failed"
        ),
        text: extractApiErrorMessage(err, this._i18n.localize),
      });
      return;
    }
    fireEvent(this, "ha-refresh-backup-info");
    this._dataTable.clearSelection();
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item.value;

    if (action === "upload_backup") {
      this._uploadBackup();
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .loading {
          display: flex;
        }
        ha-spinner {
          --ha-spinner-indicator-color: var(--mdc-theme-on-secondary);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-backup-backups": HaConfigBackupBackups;
  }
}
