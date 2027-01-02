import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiAlertCircle,
  mdiDelete,
  mdiDotsVertical,
  mdiDownload,
  mdiEye,
  mdiHelpCircleOutline,
  mdiOpenInNew,
  mdiPlus,
  mdiShareVariant,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { storage } from "../../../common/decorators/storage";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
} from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { mainWindow } from "../../../common/dom/get_main_window";
import { navigate, replaceCurrentUrl } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { currentPath } from "../../../common/url/current-path";
import { extractSearchParam } from "../../../common/url/search-params";
import { hasRejectedItems } from "../../../common/util/promise-all-settled-results";
import type {
  DataTableColumnContainer,
  DataTableColumnData,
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
import "../../../components/ha-icon-button";
import type { HaIconButton } from "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import { showAutomationEditor } from "../../../data/automation";
import type {
  BlueprintImportResult,
  BlueprintMetaData,
  Blueprints,
} from "../../../data/blueprint";
import {
  deleteBlueprint,
  importBlueprint,
  saveBlueprint,
} from "../../../data/blueprint";
import {
  apiContext,
  configContext,
  formattersContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import { showScriptEditor } from "../../../data/script";
import { findRelated } from "../../../data/search";
import "../../../components/chips/ha-assist-chip";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../resources/styles";
import type { Route } from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { showToast } from "../../../util/toast";
import { configSections } from "../config-sections";
import { showAddBlueprintDialog } from "./show-dialog-import-blueprint";
import { renderAddShortcutTooltip } from "../../../mixins/keyboard-shortcut-mixin";

const BARE_PATH = "/config/blueprint";
const DASHBOARD_PATH = `${BARE_PATH}/dashboard`;
const IMPORT_PATH = `${DASHBOARD_PATH}/import`;

type BlueprintMetaDataPath = BlueprintMetaData & {
  path: string;
  error: boolean;
  type: "automation" | "script";
  fullpath: string;
  usageCount?: number;
};

const createNewFunctions = {
  automation: (blueprintMeta: BlueprintMetaDataPath) => {
    showAutomationEditor({
      alias: blueprintMeta.name,
      use_blueprint: { path: blueprintMeta.path },
    });
  },
  script: (blueprintMeta: BlueprintMetaDataPath) => {
    showScriptEditor({
      alias: blueprintMeta.name,
      use_blueprint: { path: blueprintMeta.path },
    });
  },
};

@customElement("ha-blueprint-overview")
class HaBlueprintOverview extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public blueprints!: Record<
    "automation" | "script",
    Blueprints
  >;

  private _tableSettings = new DataTableSettingsController(this, {
    search: "blueprint-table-search",
    sorting: "blueprint-table-sort",
    grouping: "blueprint-table-grouping",
  });

  @storage({
    key: "blueprint-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed?: string;

  @storage({
    key: "blueprint-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "blueprint-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state() private _usageCounts: Record<string, number> = {};

  private _usageCountRequest = 0;

  @state() private _usageCountsLoading = false;

  @query("#overflow-menu") private _overflowMenu?: HaDropdown;

  @state() private _overflowBlueprint?: BlueprintMetaDataPath;

  private _openingOverflow = false;

  @state() private _selected: string[] = [];

  @state() private _deletedFullpaths: string[] = [];

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  private _processedBlueprints = memoizeOne(
    (
      blueprints: Record<string, Blueprints>,
      localize: LocalizeFunc,
      usageCounts: Record<string, number>,
      deleted: string[]
    ): BlueprintMetaDataPath[] => {
      const deletedFullpaths = new Set(deleted);
      const result: any[] = [];
      Object.entries(blueprints).forEach(([type, typeBlueprints]) =>
        Object.entries(typeBlueprints).forEach(([path, blueprint]) => {
          const fullpath = `${type}/${path}`;
          if (deletedFullpaths.has(fullpath)) {
            return;
          }
          if ("error" in blueprint) {
            result.push({
              name: blueprint.error,
              type,
              translated_type: localize(
                `ui.panel.config.blueprint.overview.types.${type as "automation" | "script"}`
              ),
              error: true,
              path,
              fullpath,
              usageCount: 0,
            });
          } else {
            result.push({
              ...blueprint.metadata,
              type,
              translated_type: localize(
                `ui.panel.config.blueprint.overview.types.${type as "automation" | "script"}`
              ),
              error: false,
              path,
              fullpath,
              usageCount: usageCounts[fullpath] || 0,
            });
          }
        })
      );
      return result;
    }
  );

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      narrow: boolean
    ): DataTableColumnContainer<BlueprintMetaDataPath> => {
      const path: DataTableColumnData<BlueprintMetaDataPath> = {
        title: localize("ui.panel.config.blueprint.overview.headers.file_name"),
        sortable: true,
        filterable: true,
        flex: 2,
      };
      const usageCount: DataTableColumnData<BlueprintMetaDataPath> = {
        title: localize(
          "ui.panel.config.blueprint.overview.headers.usage_count"
        ),
        sortable: true,
        valueColumn: "usageCount",
        type: "numeric",
        minWidth: "90px",
        maxWidth: "90px",
        template: (blueprint) => {
          const count = blueprint.usageCount ?? 0;
          if (narrow) {
            if (blueprint.error) {
              return nothing;
            }
            return localize("ui.panel.config.blueprint.overview.used_count", {
              count,
            });
          }
          return html`
            <ha-assist-chip
              filled
              .active=${count > 0}
              label=${String(count)}
              title=${
                blueprint.error
                  ? String(count)
                  : localize(
                      `ui.panel.config.blueprint.overview.view_${blueprint.type}`
                    )
              }
              ?disabled=${blueprint.error}
              data-fullpath=${blueprint.fullpath}
              @click=${this._handleUsageClick}
            ></ha-assist-chip>
          `;
        },
      };
      return {
        name: {
          title: localize("ui.panel.config.blueprint.overview.headers.name"),
          main: true,
          sortable: true,
          filterable: true,
          direction: "asc",
          flex: 2,
        },
        translated_type: {
          title: localize("ui.panel.config.blueprint.overview.headers.type"),
          sortable: true,
          filterable: true,
          groupable: true,
          urlName: "type",
        },
        ...(narrow
          ? { usage_count: usageCount, path }
          : { path, usage_count: usageCount }),
        fullpath: {
          title: "fullpath",
          hidden: true,
        },
        actions: {
          lastFixed: true,
          title: "",
          label: localize("ui.panel.config.generic.headers.actions"),
          type: "overflow-menu",
          showNarrow: true,
          template: (blueprint) =>
            blueprint.error
              ? html`<ha-svg-icon
                  style="color: var(--error-color); display: block; margin-inline-end: 12px; margin-inline-start: auto;"
                  .path=${mdiAlertCircle}
                ></ha-svg-icon>`
              : html`
                  <ha-icon-button
                    .blueprint=${blueprint}
                    .label=${localize("ui.common.overflow_menu")}
                    .path=${mdiDotsVertical}
                    @click=${this._toggleOverflowMenu}
                  ></ha-icon-button>
                `,
        },
      };
    }
  );

  public connectedCallback() {
    // Move to the dashboard path before the URL controllers connect, they
    // keep the path they connected on. The router only gets there from the
    // bare path after this, and the import path is left for the dashboard.
    // Reads the URL, as a cached config panel reconnects this page with its
    // old route on the way to another page.
    const path = currentPath().replace(/\/$/, "");
    const importUrl =
      path === IMPORT_PATH
        ? (extractSearchParam("blueprint_url") ?? "")
        : undefined;

    if (path === BARE_PATH || importUrl !== undefined) {
      const search = importUrl === undefined ? mainWindow.location.search : "";
      replaceCurrentUrl(
        __DEMO__
          ? `${mainWindow.location.pathname}${search}#${DASHBOARD_PATH}`
          : `${DASHBOARD_PATH}${search}`
      );
      fireEvent(mainWindow, "location-changed", { replace: true });
    }

    super.connectedCallback();

    if (importUrl) {
      this._addBlueprint(importUrl);
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._loadUsageCounts();
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("blueprints") && this._deletedFullpaths.length) {
      this._deletedFullpaths = [];
    }
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (changedProps.has("blueprints")) {
      this._loadUsageCounts();
    }
  }

  private _toggleOverflowMenu = (
    ev: HASSDomCurrentTargetEvent<
      HaIconButton & { blueprint: BlueprintMetaDataPath }
    >
  ) => {
    if (!this._overflowMenu) {
      return;
    }

    if (this._overflowMenu.anchorElement === ev.currentTarget) {
      this._overflowMenu.anchorElement = undefined;
      return;
    }
    this._openingOverflow = true;
    this._overflowMenu.anchorElement = ev.currentTarget;
    this._overflowBlueprint = ev.currentTarget.blueprint;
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
    this._overflowBlueprint = undefined;
  };

  private _handleOverflowAction = (ev: HaDropdownSelectEvent) => {
    const blueprint = this._overflowBlueprint;
    if (!blueprint) {
      return;
    }
    switch (ev.detail.item.value) {
      case "create":
        this._createNew(blueprint);
        break;
      case "view":
        this._showUsed(blueprint);
        break;
      case "share":
        this._share(blueprint);
        break;
      case "re_import":
        this._reImport(blueprint);
        break;
      case "delete":
        this._delete(blueprint);
        break;
    }
  };

  protected render(): TemplateResult {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config"
        .route=${this.route}
        .tabs=${configSections.automations}
        .columns=${this._columns(this._localize, this.narrow)}
        .data=${this._processedBlueprints(
          this.blueprints,
          this._localize,
          this._usageCounts,
          this._deletedFullpaths
        )}
        id="fullpath"
        .noDataText=${this._localize(
          "ui.panel.config.blueprint.overview.no_blueprints"
        )}
        has-fab
        clickable
        @row-click=${this._handleRowClicked}
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
        .appendRow=${html`<div
          class="mdc-data-table__cell"
          style="width: 100%; text-align: center;"
          role="cell"
        >
          <ha-button
            appearance="plain"
            href=${documentationUrlForVersion(
              this._haVersion ?? "",
              "/get-blueprints"
            )}
            target="_blank"
            rel="noreferrer noopener"
            size="s"
          >
            ${this._localize(
              "ui.panel.config.blueprint.overview.discover_more"
            )}
            <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
          </ha-button>
        </div>`}
        .initialGroupColumn=${this._tableSettings.grouping}
        .initialCollapsedGroups=${this._activeCollapsed}
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
      >
        <ha-icon-button
          slot="toolbar-icon"
          .label=${this._localize("ui.common.help")}
          .path=${mdiHelpCircleOutline}
          @click=${this._showHelp}
        ></ha-icon-button>
        <ha-assist-chip
          slot="selection-bar"
          .label=${this._localize("ui.common.delete")}
          .disabled=${this._usageCountsLoading || !this._selected.length}
          @click=${this._removeSelected}
        ></ha-assist-chip>
        <ha-button
          slot="fab"
          id="fab"
          size="l"
          @click=${this._addBlueprintClicked}
        >
          <ha-svg-icon slot="start" .path=${mdiDownload}></ha-svg-icon>
          ${this._localize("ui.panel.config.blueprint.overview.add_blueprint")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage-data-table>
      <ha-dropdown
        id="overflow-menu"
        @wa-select=${this._handleOverflowAction}
        @wa-after-show=${this._overflowMenuOpened}
        @wa-after-hide=${this._overflowMenuClosed}
      >
        ${this._renderOverflowItems()}
      </ha-dropdown>
    `;
  }

  private _renderOverflowItems() {
    const blueprint = this._overflowBlueprint;
    if (!blueprint) {
      return nothing;
    }

    return html`
      <ha-dropdown-item value="create">
        <ha-svg-icon .path=${mdiPlus} slot="icon"></ha-svg-icon>
        ${this._localize(`ui.panel.config.blueprint.overview.create_${blueprint.type}`)}
      </ha-dropdown-item>
      <ha-dropdown-item value="view">
        <ha-svg-icon .path=${mdiEye} slot="icon"></ha-svg-icon>
        ${this._localize(`ui.panel.config.blueprint.overview.view_${blueprint.domain}`)}
      </ha-dropdown-item>
      <ha-dropdown-item value="share" .disabled=${!blueprint.source_url}>
        <ha-svg-icon .path=${mdiShareVariant} slot="icon"></ha-svg-icon>
        ${this._localize(blueprint.source_url ? "ui.panel.config.blueprint.overview.share_blueprint" : "ui.panel.config.blueprint.overview.share_blueprint_no_url")}
      </ha-dropdown-item>
      <ha-dropdown-item value="re_import" .disabled=${!blueprint.source_url}>
        <ha-svg-icon .path=${mdiDownload} slot="icon"></ha-svg-icon>
        ${this._localize(blueprint.source_url ? "ui.panel.config.blueprint.overview.re_import_blueprint" : "ui.panel.config.blueprint.overview.re_import_blueprint_no_url")}
      </ha-dropdown-item>
      <wa-divider></wa-divider>
      <ha-dropdown-item value="delete" variant="danger">
        <ha-svg-icon .path=${mdiDelete} slot="icon"></ha-svg-icon>
        ${this._localize("ui.panel.config.blueprint.overview.delete_blueprint")}
      </ha-dropdown-item>
    `;
  }

  private _showHelp() {
    showAlertDialog(this, {
      title: this._localize("ui.panel.config.blueprint.caption"),
      text: html`
        ${this._localize("ui.panel.config.blueprint.overview.introduction")}
        <p>
          <a
            href=${documentationUrlForVersion(
              this._haVersion ?? "",
              "/docs/automation/using_blueprints/"
            )}
            target="_blank"
            rel="noreferrer"
          >
            ${this._localize("ui.panel.config.blueprint.overview.learn_more")}
          </a>
        </p>
      `,
    });
  }

  private _addBlueprint(url?: string) {
    showAddBlueprintDialog(this, {
      url,
      importedCallback: () => this._reload(),
    });
  }

  private _addBlueprintClicked(): void {
    this._addBlueprint();
  }

  private _reload() {
    fireEvent(this, "reload-blueprints");
  }

  private async _loadUsageCounts() {
    if (!this.blueprints) {
      return;
    }

    const request = ++this._usageCountRequest;
    this._usageCountsLoading = true;
    const usageCounts: Record<string, number> = {};

    const blueprintList = this._processedBlueprints(
      this.blueprints,
      this._localize,
      {},
      this._deletedFullpaths
    );

    await Promise.all(
      blueprintList.map(async (blueprint) => {
        if (blueprint.error) {
          usageCounts[blueprint.fullpath] = 0;
          return;
        }
        try {
          const related = await findRelated(
            this._api,
            `${blueprint.domain}_blueprint`,
            blueprint.path
          );
          const count =
            (related.automation?.length || 0) + (related.script?.length || 0);
          usageCounts[blueprint.fullpath] = count;
        } catch (_err) {
          usageCounts[blueprint.fullpath] = 0;
        }
      })
    );

    if (request === this._usageCountRequest) {
      this._usageCounts = usageCounts;
      this._usageCountsLoading = false;
    }
  }

  private _handleRowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const blueprint = this._processedBlueprints(
      this.blueprints,
      this._localize,
      this._usageCounts,
      this._deletedFullpaths
    ).find((b) => b.fullpath === ev.detail.id)!;
    if (blueprint.error) {
      showAlertDialog(this, {
        title: this._localize("ui.panel.config.blueprint.overview.error", {
          path: blueprint.path,
        }),
        text: blueprint.name,
      });
      return;
    }
    this._createNew(blueprint);
  }

  private _handleUsageClick = (ev: HASSDomCurrentTargetEvent<HTMLElement>) => {
    ev.stopPropagation();
    ev.preventDefault();
    const target = ev.currentTarget as HTMLElement | null;
    const fullpath = target?.dataset.fullpath;
    if (!fullpath) {
      return;
    }
    const blueprint = this._processedBlueprints(
      this.blueprints,
      this._localize,
      this._usageCounts,
      this._deletedFullpaths
    ).find((item) => item.fullpath === fullpath);
    if (!blueprint || blueprint.error) {
      return;
    }
    this._showUsed(blueprint);
  };

  private _showUsed = (blueprint: BlueprintMetaDataPath) => {
    navigate(
      `/config/${blueprint.domain}/dashboard?blueprint=${encodeURIComponent(
        blueprint.path
      )}`
    );
  };

  private _createNew = (blueprint: BlueprintMetaDataPath) => {
    createNewFunctions[blueprint.domain](blueprint);
  };

  private _share = (blueprint: BlueprintMetaDataPath) => {
    const params = new URLSearchParams();
    params.append("redirect", "blueprint_import");
    params.append("blueprint_url", blueprint.source_url!);
    window.open(
      `https://my.home-assistant.io/create-link/?${params.toString()}`
    );
  };

  private _reImport = async (blueprint: BlueprintMetaDataPath) => {
    const result = await showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.blueprint.overview.re_import_confirm_title"
      ),
      text: html`
        ${this._localize(
          "ui.panel.config.blueprint.overview.re_import_confirm_text"
        )}
      `,
      confirmText: this._localize(
        "ui.panel.config.blueprint.overview.re_import_confirm_action"
      ),
      warning: true,
    });

    if (!result) {
      return;
    }

    let importResult: BlueprintImportResult;
    try {
      importResult = await importBlueprint(
        this._api.callWS,
        blueprint.source_url!
      );
    } catch (err) {
      showToast(this, {
        message: this._localize(
          "ui.panel.config.blueprint.overview.re_import_error_source_not_found"
        ),
      });
      throw err;
    }

    try {
      await saveBlueprint(
        this._api.callWS,
        blueprint.domain,
        blueprint.path,
        importResult!.raw_data,
        blueprint.source_url,
        true
      );
    } catch (err: any) {
      showToast(this, {
        message: this._localize(
          "ui.panel.config.blueprint.overview.re_import_error_save",
          { error: err.message }
        ),
      });
      throw err;
    }

    fireEvent(this, "reload-blueprints");

    showToast(this, {
      message: this._localize(
        "ui.panel.config.blueprint.overview.re_import_success",
        { name: importResult!.blueprint.metadata.name }
      ),
    });
  };

  private _delete = async (blueprint: BlueprintMetaDataPath) => {
    const related = await findRelated(
      this._api,
      `${blueprint.domain}_blueprint`,
      blueprint.path
    );
    if (related.automation?.length || related.script?.length) {
      const type = this._localize(
        `ui.panel.config.blueprint.overview.types_plural.${blueprint.domain}`
      );
      const result = await showConfirmationDialog(this, {
        title: this._localize(
          "ui.panel.config.blueprint.overview.blueprint_in_use_title"
        ),
        text: this._localize(
          "ui.panel.config.blueprint.overview.blueprint_in_use_text",
          {
            type,
            list: html`<ul>
              ${[...(related.automation || []), ...(related.script || [])].map(
                (item) => {
                  const automationState = this._states?.[item];
                  return html`<li>
                    ${
                      automationState
                        ? `${this._formatters.formatEntityName(automationState)} (${item})`
                        : item
                    }
                  </li>`;
                }
              )}
            </ul>`,
          }
        ),
        confirmText: this._localize(
          `ui.panel.config.blueprint.overview.blueprint_in_use_view_${blueprint.domain}`
        ),
      });
      if (result) {
        navigate(
          `/config/${blueprint.domain}/dashboard?blueprint=${encodeURIComponent(
            blueprint.path
          )}`
        );
      }
      return;
    }
    if (
      !(await showConfirmationDialog(this, {
        title: this._localize(
          "ui.panel.config.blueprint.overview.confirm_delete_title"
        ),
        text: this._localize(
          "ui.panel.config.blueprint.overview.confirm_delete_text",
          { name: blueprint.name }
        ),
        confirmText: this._localize("ui.common.delete"),
        dismissText: this._localize("ui.common.cancel"),
        destructive: true,
      }))
    ) {
      return;
    }
    await deleteBlueprint(this._api.callWS, blueprint.domain, blueprint.path);
    fireEvent(this, "reload-blueprints");
  };

  private _handleSelectionChanged = (
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void => {
    this._selected = ev.detail.value;
  };

  private _removeSelected = async () => {
    const rows = this._processedBlueprints(
      this.blueprints,
      this._localize,
      this._usageCounts,
      this._deletedFullpaths
    );
    const selectedRows = rows.filter((row) =>
      this._selected.includes(row.fullpath)
    );
    const usageChecks = await Promise.allSettled(
      selectedRows.map((row) =>
        findRelated(this._api, `${row.type}_blueprint`, row.path)
      )
    );
    if (usageChecks.some((check) => check.status === "rejected")) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.blueprint.overview.delete_check_failed_title"
        ),
        text: this._localize(
          "ui.panel.config.blueprint.overview.delete_check_failed"
        ),
      });
      return;
    }
    const deletable = selectedRows.filter((_row, index) => {
      const check = usageChecks[index];
      return (
        check.status === "fulfilled" &&
        !check.value.automation?.length &&
        !check.value.script?.length
      );
    });
    if (!deletable.length) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.blueprint.overview.delete_none_deletable_title"
        ),
        text: this._localize(
          "ui.panel.config.blueprint.overview.delete_none_deletable"
        ),
      });
      return;
    }
    const allDeletable = deletable.length === selectedRows.length;
    let deleteFailed = false;
    showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.blueprint.overview.confirm_delete_selected_title"
      ),
      text: this._localize(
        allDeletable
          ? "ui.panel.config.blueprint.overview.confirm_delete_selected"
          : "ui.panel.config.blueprint.overview.confirm_delete_selected_partly",
        allDeletable
          ? { count: deletable.length }
          : { deletable: deletable.length, selected: selectedRows.length }
      ),
      confirmText: this._localize("ui.common.delete"),
      dismissText: this._localize("ui.common.cancel"),
      destructive: true,
      action: async () => {
        const results = await Promise.allSettled(
          deletable.map((row) =>
            deleteBlueprint(this._api.callWS, row.type, row.path)
          )
        );
        const deleted = new Set(
          deletable
            .filter((_row, index) => results[index].status === "fulfilled")
            .map((row) => row.fullpath)
        );
        this._deletedFullpaths = [...this._deletedFullpaths, ...deleted];
        deleteFailed = hasRejectedItems(results);
        this._dataTable.clearSelection();
        fireEvent(this, "reload-blueprints");
      },
    }).then((confirmed) => {
      if (confirmed && deleteFailed) {
        showAlertDialog(this, {
          title: this._localize(
            "ui.panel.config.blueprint.overview.delete_failed_title"
          ),
          text: this._localize(
            "ui.panel.config.blueprint.overview.delete_failed"
          ),
        });
      }
    });
  };

  private _handleCollapseChanged(ev: CustomEvent) {
    this._activeCollapsed = ev.detail.value;
  }

  private _handleColumnsChanged(ev: CustomEvent) {
    this._activeColumnOrder = ev.detail.columnOrder;
    this._activeHiddenColumns = ev.detail.hiddenColumns;
  }

  static get styles(): CSSResultGroup {
    return haStyle;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-blueprint-overview": HaBlueprintOverview;
  }
}
