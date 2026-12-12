import {
  mdiCheck,
  mdiDelete,
  mdiDotsVertical,
  mdiHomeCircleOutline,
  mdiHomeEdit,
  mdiPencil,
  mdiPlus,
  mdiContentDuplicate,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoize from "memoize-one";
import { DataTableSettingsController } from "../../../../common/controllers/data-table-settings-controller";
import { storage } from "../../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { navigate } from "../../../../common/navigate";
import { stringCompare } from "../../../../common/string/compare";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { hasRejectedItems } from "../../../../common/util/promise-all-settled-results";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
  SelectionChangedEvent,
} from "../../../../components/data-table/ha-data-table";
import "../../../../components/chips/ha-assist-chip";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-icon";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-icon-overflow-menu";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tooltip";
import { saveFrontendSystemData } from "../../../../data/frontend";
import type { LovelaceRawConfig } from "../../../../data/lovelace/config/types";
import {
  isStrategyDashboard,
  saveConfig,
  fetchConfig,
} from "../../../../data/lovelace/config/types";
import { fetchResources } from "../../../../data/lovelace/resource";
import type {
  LovelaceDashboard,
  LovelaceDashboardCreateParams,
  LovelaceDashboardSuggestions,
} from "../../../../data/lovelace/dashboard";
import {
  createDashboard,
  deleteDashboard,
  fetchDashboards,
  updateDashboard,
} from "../../../../data/lovelace/dashboard";
import {
  DEFAULT_PANEL,
  getPanelIcon,
  getPanelTitle,
  updatePanel,
} from "../../../../data/panel";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import type { WindowWithPreloads } from "../../../../data/preloads";
import "../../../../layouts/hass-loading-screen";
import "../../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../../layouts/hass-tabs-subpage-data-table";
import type { HomeAssistant, Route } from "../../../../types";
import { loadLovelaceResources } from "../../../lovelace/common/load-resources";
import { loadDashboardStrategyWithCreateSuggestions } from "../../../lovelace/strategies/get-strategy";
import type { NewDashboardSelection } from "../../dashboard/show-dialog-new-dashboard";
import { showNewDashboardDialog } from "../../dashboard/show-dialog-new-dashboard";
import { lovelaceTabs } from "../ha-config-lovelace";
import { showDashboardConfigureStrategyDialog } from "./show-dialog-lovelace-dashboard-configure-strategy";
import { replaceDashboardLinks } from "./replace-dashboard-links";
import { showDashboardDetailDialog } from "./show-dialog-lovelace-dashboard-detail";
import { showPanelDetailDialog } from "./show-dialog-panel-detail";
import { renderAddShortcutTooltip } from "../../../../mixins/keyboard-shortcut-mixin";

export const PANEL_DASHBOARDS = [
  "home",
  "light",
  "security",
  "climate",
  "energy",
  "maintenance",
] as string[];

type DataTableItem = Pick<
  LovelaceDashboard,
  "icon" | "title" | "show_in_sidebar" | "require_admin" | "mode" | "url_path"
> & {
  default: boolean;
  filename: string;
  localized_type: string;
  type: string;
};

@customElement("ha-config-lovelace-dashboards")
export class HaConfigLovelaceDashboards extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _dashboards: LovelaceDashboard[] = [];

  @state() private _loading = true;

  @state() private _loadFailed = false;

  @state() private _selected: string[] = [];

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  private _tableSettings = new DataTableSettingsController(
    this,
    {
      search: "lovelace-dashboards-table-search",
      sorting: "lovelace-dashboards-table-sort",
      grouping: "lovelace-dashboards-table-grouping",
    },
    { defaultGrouping: "localized_type" }
  );

  @storage({
    key: "lovelace-dashboards-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "lovelace-dashboards-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  @storage({
    key: "lovelace-dashboards-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed: string[] = [];

  public willUpdate() {
    if (!this.hasUpdated) {
      this.hass.loadFragmentTranslation("lovelace");
    }
  }

  private _columns = memoize(
    (
      narrow: boolean,
      _language,
      dashboards,
      localize: LocalizeFunc
    ): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<DataTableItem> = {
        icon: {
          title: "",
          moveable: false,
          showNarrow: true,
          label: localize(
            "ui.panel.config.lovelace.dashboards.picker.headers.icon"
          ),
          type: "icon",
          template: (dashboard) =>
            dashboard.icon
              ? html`
                  <ha-icon slot="item-icon" .icon=${dashboard.icon}></ha-icon>
                `
              : nothing,
        },
        title: {
          title: localize(
            "ui.panel.config.lovelace.dashboards.picker.headers.title"
          ),
          main: true,
          sortable: true,
          filterable: true,
          flex: 2,
          template: narrow
            ? undefined
            : (dashboard) => html`
                <span
                  style="display:flex; align-items:center; gap: var(--ha-space-2); min-width:0; width:100%;"
                >
                  <span
                    style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;"
                    >${dashboard.title}</span
                  >
                  ${
                    dashboard.default
                      ? html`
                          <ha-svg-icon
                            .id="default-icon-${dashboard.title}"
                            style="flex-shrink:0;"
                            .path=${mdiHomeCircleOutline}
                          ></ha-svg-icon>
                          <ha-tooltip
                            .for="default-icon-${dashboard.title}"
                            placement="right"
                          >
                            ${this.hass.localize(
                              `ui.panel.config.lovelace.dashboards.default_dashboard`
                            )}
                          </ha-tooltip>
                        `
                      : nothing
                  }
                </span>
              `,
        },
      };

      columns.localized_type = {
        title: localize(
          "ui.panel.config.lovelace.dashboards.picker.headers.type"
        ),
        sortable: true,
        groupable: true,
        filterable: true,
        urlName: "type",
      };

      columns.mode = {
        title: localize(
          "ui.panel.config.lovelace.dashboards.picker.headers.conf_mode"
        ),
        sortable: true,
        filterable: true,
        template: (dashboard) => html`
          ${
            this.hass.localize(
              `ui.panel.config.lovelace.dashboards.conf_mode.${dashboard.mode}`
            ) || dashboard.mode
          }
        `,
      };
      if (dashboards.some((dashboard) => dashboard.filename)) {
        columns.filename = {
          title: localize(
            "ui.panel.config.lovelace.dashboards.picker.headers.filename"
          ),
          sortable: true,
          filterable: true,
        };
      }
      columns.require_admin = {
        title: localize(
          "ui.panel.config.lovelace.dashboards.picker.headers.require_admin"
        ),
        sortable: true,
        hidden: narrow,
        type: "icon",
        minWidth: "120px",
        maxWidth: "120px",
        template: (dashboard) =>
          dashboard.require_admin
            ? html`<ha-svg-icon .path=${mdiCheck}></ha-svg-icon>`
            : html`—`,
      };
      columns.show_in_sidebar = {
        title: localize(
          "ui.panel.config.lovelace.dashboards.picker.headers.sidebar"
        ),
        hidden: narrow,
        type: "icon",
        minWidth: "120px",
        maxWidth: "120px",
        template: (dashboard) =>
          dashboard.show_in_sidebar
            ? html`<ha-svg-icon .path=${mdiCheck}></ha-svg-icon>`
            : html`—`,
      };

      columns.actions = {
        title: "",
        label: this.hass.localize("ui.panel.config.generic.headers.actions"),
        type: "overflow-menu",
        showNarrow: true,
        moveable: false,
        hideable: false,
        template: (dashboard) => html`
          <ha-icon-overflow-menu
            narrow
            .items=${[
              {
                path: mdiHomeEdit,
                label: localize(
                  "ui.panel.config.lovelace.dashboards.picker.set_as_default"
                ),
                action: () => this._handleSetAsDefault(dashboard),
                disabled: dashboard.default,
              },
              ...(dashboard.type === "built_in"
                ? [
                    {
                      path: mdiPencil,
                      label: this.hass.localize(
                        "ui.panel.config.lovelace.dashboards.picker.edit"
                      ),
                      action: () => this._handleEditPanel(dashboard),
                    },
                  ]
                : []),
              ...(dashboard.type === "user_created" &&
              dashboard.mode === "storage"
                ? [
                    {
                      path: mdiPencil,
                      label: this.hass.localize(
                        "ui.panel.config.lovelace.dashboards.picker.edit"
                      ),
                      action: () => this._handleEdit(dashboard),
                    },
                    {
                      path: mdiContentDuplicate,
                      label: this.hass.localize(
                        "ui.panel.config.lovelace.dashboards.picker.duplicate"
                      ),
                      action: () => this._handleDuplicate(dashboard),
                    },
                    {
                      label: this.hass.localize(
                        "ui.panel.config.lovelace.dashboards.picker.delete"
                      ),
                      path: mdiDelete,
                      action: () => this._handleDelete(dashboard),
                      warning: true,
                    },
                  ]
                : []),
            ]}
          >
          </ha-icon-overflow-menu>
        `,
      };

      return columns;
    }
  );

  private _getItems = memoize(
    (
      dashboards: LovelaceDashboard[],
      defaultUrlPath: string | null,
      panels: HomeAssistant["panels"]
    ) => {
      const result: DataTableItem[] = [];

      PANEL_DASHBOARDS.forEach((panel) => {
        const panelInfo = panels[panel];
        if (!panelInfo) {
          return;
        }
        const item: DataTableItem = {
          icon: getPanelIcon(panelInfo),
          title:
            getPanelTitle(this.hass.localize, panelInfo) || panelInfo.url_path,
          show_in_sidebar: panelInfo.show_in_sidebar || false,
          mode: "storage",
          url_path: panelInfo.url_path,
          filename: "",
          default: defaultUrlPath === panelInfo.url_path,
          require_admin: panelInfo.require_admin || false,
          type: "built_in",
          localized_type: this._localizeType("built_in"),
        };
        result.push(item);
      });

      result.push(
        ...dashboards
          .sort((a, b) =>
            stringCompare(a.title, b.title, this.hass.locale.language)
          )
          .map(
            (dashboard) =>
              ({
                filename: "",
                ...dashboard,
                default: defaultUrlPath === dashboard.url_path,
                type: "user_created",
                localized_type: this._localizeType("user_created"),
              }) satisfies DataTableItem
          )
      );
      return result;
    }
  );

  private _localizeType = (type: "user_created" | "built_in") =>
    this.hass.localize(
      `ui.panel.config.lovelace.dashboards.picker.type.${type}`
    );

  protected render() {
    if (!this.hass || this._dashboards === undefined) {
      return html` <hass-loading-screen></hass-loading-screen> `;
    }

    const defaultPanel = this.hass.systemData?.default_panel || DEFAULT_PANEL;

    return html`
      <hass-tabs-subpage-data-table
        .hass=${this.hass}
        .narrow=${this.narrow}
        back-path="/config"
        .route=${this.route}
        .tabs=${lovelaceTabs}
        .columns=${this._columns(
          this.narrow,
          this.hass.language,
          this._dashboards,
          this.hass.localize
        )}
        .loading=${this._loading}
        .data=${
          this._loading
            ? []
            : this._getItems(this._dashboards, defaultPanel, this.hass.panels)
        }
        .initialGroupColumn=${this._tableSettings.grouping}
        .initialCollapsedGroups=${this._activeCollapsed}
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        ?sync-url=${!this._loading && !this._loadFailed}
        @row-click=${this._handleRowClicked}
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
        .loadError=${
          this._loadFailed
            ? this.hass.localize(
                "ui.panel.config.lovelace.dashboards.picker.load_failed"
              )
            : undefined
        }
        @retry-load=${this._retryGetDashboards}
        id="url_path"
        has-fab
        clickable
      >
        <ha-dropdown slot="toolbar-icon">
          <ha-icon-button
            slot="trigger"
            .label=${this.hass.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          <a href="/config/lovelace/resources">
            <ha-dropdown-item>
              ${this.hass.localize(
                "ui.panel.config.lovelace.resources.caption"
              )}
            </ha-dropdown-item>
          </a>
        </ha-dropdown>
        <ha-assist-chip
          slot="selection-bar"
          .label=${this.hass.localize("ui.common.delete")}
          .disabled=${!this._deletableSelected().length}
          @click=${this._removeSelected}
        ></ha-assist-chip>
        <ha-button slot="fab" id="fab" size="l" @click=${this._addDashboard}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this.hass.localize(
            "ui.panel.config.lovelace.dashboards.picker.add_dashboard"
          )}
        </ha-button>
        ${renderAddShortcutTooltip(this.hass, "fab")}
      </hass-tabs-subpage-data-table>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);

    const preloadWindow = window as WindowWithPreloads;
    if (!preloadWindow.llResProm) {
      preloadWindow.llResProm = fetchResources(this.hass.connection);
    }

    preloadWindow.llResProm
      .then((resources) => {
        loadLovelaceResources(resources, this.hass);
      })
      .catch((err: unknown) => {
        preloadWindow.llResProm = undefined;
        // eslint-disable-next-line
        console.error("Unable to preload Lovelace resources", err);
      });

    this._getDashboards();
  }

  private async _getDashboards() {
    try {
      this._dashboards = await fetchDashboards(this.hass.callWS);
      this._loadFailed = false;
    } catch {
      this._loadFailed = true;
    } finally {
      this._loading = false;
    }
  }

  private _retryGetDashboards() {
    this._loading = true;
    this._getDashboards();
  }

  private _handleRowClicked(ev: CustomEvent) {
    ev.stopPropagation();
    const urlPath = (ev.detail as RowClickedEvent).id;
    navigate(`/${urlPath}`);
  }

  private _handleEdit(item: DataTableItem) {
    const urlPath = item.url_path;

    if (urlPath === "energy") {
      navigate("/config/energy");
      return;
    }
    const dashboard = this._dashboards.find((res) => res.url_path === urlPath);
    this._openDetailDialog(dashboard, urlPath);
  }

  private _handleEditPanel(item: DataTableItem) {
    const panelInfo = this.hass.panels[item.url_path];
    if (!panelInfo) {
      return;
    }
    const defaultPanel = this.hass.systemData?.default_panel || DEFAULT_PANEL;
    showPanelDetailDialog(this, {
      urlPath: panelInfo.url_path,
      title: getPanelTitle(this.hass.localize, panelInfo) || panelInfo.url_path,
      icon: getPanelIcon(panelInfo),
      requireAdmin: panelInfo.require_admin || false,
      showInSidebar: panelInfo.show_in_sidebar || false,
      isDefault: panelInfo.url_path === defaultPanel,
      updatePanel: async (values) => {
        await updatePanel(this.hass!, panelInfo.url_path, values);
      },
    });
  }

  private _handleSetAsDefault = async (item: DataTableItem) => {
    if (item.default) {
      return;
    }

    if (item.require_admin) {
      showAlertDialog(this, {
        title: this.hass.localize(
          "ui.panel.config.lovelace.dashboards.detail.set_default_admin_only_title"
        ),
        text: this.hass.localize(
          "ui.panel.config.lovelace.dashboards.detail.set_default_admin_only_text"
        ),
      });
      return;
    }

    const confirm = await showConfirmationDialog(this, {
      title: this.hass.localize(
        "ui.panel.config.lovelace.dashboards.detail.set_default_confirm_title"
      ),
      text: html`${this.hass.localize(
          "ui.panel.config.lovelace.dashboards.detail.set_default_confirm_text"
        )}<br /><br /><ha-alert alert-type="info"
          >${this.hass.localize(
            "ui.panel.config.lovelace.dashboards.detail.set_default_confirm_note"
          )}</ha-alert
        >`,
      confirmText: this.hass.localize("ui.common.ok"),
      dismissText: this.hass.localize("ui.common.cancel"),
      destructive: false,
    });

    if (!confirm) {
      return;
    }

    await saveFrontendSystemData(this.hass.connection, "core", {
      ...this.hass.systemData,
      default_panel: item.url_path,
    });
  };

  private _handleDelete = async (item: DataTableItem) => {
    const dashboard = this._dashboards.find(
      (res) => res.url_path === item.url_path
    );
    if (!dashboard) {
      return;
    }
    this._deleteDashboard(dashboard);
  };

  private _handleDuplicate = async (item: DataTableItem) => {
    try {
      const config = await fetchConfig(
        this.hass.connection,
        item.url_path,
        false
      ).catch((err) => {
        if (err.code === "config_not_found") {
          return undefined;
        }
        throw err;
      });

      const title = this.hass.localize(
        "ui.panel.config.lovelace.dashboards.duplicate_title",
        { title: item.title }
      );

      this._openDetailDialog(
        undefined,
        undefined,
        config,
        { title, icon: item.icon },
        item.url_path
      );
    } catch {
      showAlertDialog(this, {
        text: this.hass.localize(
          "ui.panel.config.lovelace.dashboards.duplicate_failed"
        ),
      });
    }
  };

  private async _addDashboard() {
    showNewDashboardDialog(this, {
      selectConfig: async ({ config }: NewDashboardSelection) => {
        let fieldSuggestions: LovelaceDashboardSuggestions | undefined;

        if (config && isStrategyDashboard(config)) {
          const { strategyClass, fieldSuggestions: suggested } =
            await loadDashboardStrategyWithCreateSuggestions(
              this.hass,
              config.strategy.type
            );
          fieldSuggestions = suggested;

          if (strategyClass.configRequired) {
            showDashboardConfigureStrategyDialog(this, {
              config: config,
              saveConfig: async (updatedConfig) => {
                const { fieldSuggestions: afterConfigure } =
                  await loadDashboardStrategyWithCreateSuggestions(
                    this.hass,
                    updatedConfig.strategy.type
                  );
                this._openDetailDialog(
                  undefined,
                  undefined,
                  updatedConfig,
                  afterConfigure
                );
              },
            });
            return;
          }
        }

        this._openDetailDialog(undefined, undefined, config, fieldSuggestions);
      },
    });
  }

  private async _openDetailDialog(
    dashboard?: LovelaceDashboard,
    urlPath?: string,
    defaultConfig?: LovelaceRawConfig,
    fieldSuggestions?: LovelaceDashboardSuggestions,
    duplicateOfUrlPath?: string
  ): Promise<void> {
    const defaultPanel = this.hass.systemData?.default_panel || DEFAULT_PANEL;
    showDashboardDetailDialog(this, {
      dashboard,
      urlPath,
      isDefault: dashboard?.url_path === defaultPanel,
      suggestions: fieldSuggestions,
      takenUrlPaths: dashboard
        ? undefined
        : this._collectTakenDashboardUrlPaths(),
      createDashboard: async (values: LovelaceDashboardCreateParams) => {
        const created = await createDashboard(this.hass!, values);
        this._dashboards = this._dashboards!.concat(created).sort(
          (res1, res2) =>
            stringCompare(
              res1.url_path,
              res2.url_path,
              this.hass.locale.language
            )
        );
        if (defaultConfig) {
          await saveConfig(
            this.hass.callWS,
            created.url_path,
            duplicateOfUrlPath
              ? replaceDashboardLinks(
                  defaultConfig,
                  duplicateOfUrlPath,
                  created.url_path
                )
              : defaultConfig
          );
        }
      },
      updateDashboard: async (values) => {
        const updated = await updateDashboard(
          this.hass!,
          dashboard!.id,
          values
        );
        this._dashboards = this._dashboards!.map((res) =>
          res === dashboard ? updated : res
        );
      },
      removeDashboard: async () => {
        if (!dashboard) {
          return false;
        }
        return this._deleteDashboard(dashboard);
      },
    });
  }

  private _collectTakenDashboardUrlPaths(): ReadonlySet<string> {
    const taken = new Set<string>();
    for (const d of this._dashboards ?? []) {
      taken.add(d.url_path);
    }
    for (const path of Object.keys(this.hass.panels)) {
      taken.add(path);
    }
    taken.add("lovelace");
    return taken;
  }

  private async _deleteDashboard(
    dashboard: LovelaceDashboard
  ): Promise<boolean> {
    const confirm = await showConfirmationDialog(this, {
      title: this.hass!.localize(
        "ui.panel.config.lovelace.dashboards.confirm_delete_title",
        { dashboard_title: dashboard.title }
      ),
      text: this.hass!.localize(
        "ui.panel.config.lovelace.dashboards.confirm_delete_text"
      ),
      confirmText: this.hass!.localize("ui.common.delete"),
      destructive: true,
    });
    if (!confirm) {
      return false;
    }
    try {
      await deleteDashboard(this.hass!, dashboard.id);
      this._dashboards = this._dashboards.filter((res) => res !== dashboard);
      return true;
    } catch (_err: any) {
      return false;
    }
  }

  private _deletableSelected = () =>
    this._dashboards.filter(
      (dashboard) =>
        this._selected.includes(dashboard.url_path) &&
        dashboard.mode === "storage"
    );

  private _handleSelectionChanged = (
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void => {
    this._selected = ev.detail.value;
  };

  private _removeSelected = () => {
    const deletable = this._deletableSelected();
    const allDeletable = deletable.length === this._selected.length;
    let deleteFailed = false;
    showConfirmationDialog(this, {
      title: this.hass.localize(
        "ui.panel.config.lovelace.dashboards.confirm_delete_selected_title"
      ),
      text: this.hass.localize(
        allDeletable
          ? "ui.panel.config.lovelace.dashboards.confirm_delete_selected"
          : "ui.panel.config.lovelace.dashboards.confirm_delete_selected_partly",
        allDeletable
          ? { count: deletable.length }
          : { deletable: deletable.length, selected: this._selected.length }
      ),
      confirmText: this.hass.localize("ui.common.delete"),
      dismissText: this.hass.localize("ui.common.cancel"),
      destructive: true,
      action: async () => {
        const results = await Promise.allSettled(
          deletable.map((dashboard) =>
            deleteDashboard(this.hass!, dashboard.id)
          )
        );
        const deletedUrlPaths = new Set(
          deletable
            .filter(
              (_dashboard, index) => results[index].status === "fulfilled"
            )
            .map((dashboard) => dashboard.url_path)
        );
        this._dashboards = this._dashboards.filter(
          (dashboard) => !deletedUrlPaths.has(dashboard.url_path)
        );
        deleteFailed = hasRejectedItems(results);
        this._dataTable.clearSelection();
      },
    }).then((confirmed) => {
      if (confirmed && deleteFailed) {
        showAlertDialog(this, {
          title: this.hass.localize(
            "ui.panel.config.lovelace.dashboards.delete_failed_title"
          ),
          text: this.hass.localize(
            "ui.panel.config.lovelace.dashboards.delete_failed"
          ),
        });
      }
    });
  };

  private _handleColumnsChanged(ev: CustomEvent) {
    this._activeColumnOrder = ev.detail.columnOrder;
    this._activeHiddenColumns = ev.detail.hiddenColumns;
  }

  private _handleCollapseChanged(ev: CustomEvent) {
    this._activeCollapsed = ev.detail.value;
  }

  static styles = css`
    ha-dropdown a {
      text-decoration: none;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-lovelace-dashboards": HaConfigLovelaceDashboards;
  }
}
