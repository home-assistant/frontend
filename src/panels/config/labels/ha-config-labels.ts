import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiDelete,
  mdiDevices,
  mdiDotsVertical,
  mdiHelpCircleOutline,
  mdiLabelOutline,
  mdiPalette,
  mdiPlus,
  mdiRobot,
  mdiScriptText,
  mdiShape,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../common/decorators/consume";
import { storage } from "../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { navigate } from "../../../common/navigate";
import type {
  FlattenObjectKeys,
  LocalizeFunc,
} from "../../../common/translations/localize";
import { hasRejectedItems } from "../../../common/util/promise-all-settled-results";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
  SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/chips/ha-assist-chip";
import "../../../components/ha-dropdown";
import type {
  HaDropdown,
  HaDropdownSelectEvent,
} from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-button";
import "../../../components/ha-icon";
import "../../../components/ha-icon-button";
import { renderLabelColorBadge } from "../../../components/ha-label-picker";
import "../../../components/ha-svg-icon";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import type {
  LabelRegistryEntry,
  LabelRegistryEntryMutableParams,
} from "../../../data/label/label_registry";
import {
  createLabelRegistryEntry,
  deleteLabelRegistryEntry,
  fetchLabelRegistry,
  updateLabelRegistryEntry,
} from "../../../data/label/label_registry";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { FrontendLocaleData } from "../../../data/translation";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import type { Route, TranslationDict } from "../../../types";
import {
  getCreatedAtTableColumn,
  getModifiedAtTableColumn,
} from "../common/data-table-columns";
import { configSections } from "../config-sections";
import { showLabelDetailDialog } from "./show-dialog-label-detail";
import { renderAddShortcutTooltip } from "../../../mixins/keyboard-shortcut-mixin";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";

type ConfigTranslationKey = FlattenObjectKeys<
  TranslationDict["ui"]["panel"]["config"]
>;

const NAVIGATION_ACTIONS: {
  value: string;
  icon: string;
  translationKey: ConfigTranslationKey;
}[] = [
  {
    value: "navigate-entities",
    icon: mdiShape,
    translationKey: "entities.caption",
  },
  {
    value: "navigate-devices",
    icon: mdiDevices,
    translationKey: "devices.caption",
  },
  {
    value: "navigate-automations",
    icon: mdiRobot,
    translationKey: "automation.caption",
  },
  {
    value: "navigate-scenes",
    icon: mdiPalette,
    translationKey: "scene.caption",
  },
  {
    value: "navigate-scripts",
    icon: mdiScriptText,
    translationKey: "script.caption",
  },
] as const;

@customElement("ha-config-labels")
export class HaConfigLabels extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config ?? undefined,
  })
  private _hassConfig?: HassConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state() private _labels: LabelRegistryEntry[] = [];

  @state() private _loading = true;

  private _tableSettings = new DataTableSettingsController(this, {
    search: "labels-table-search",
    sorting: "labels-table-sort",
  });

  @storage({
    key: "labels-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "labels-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  @query("#overflow-menu") private _overflowMenu?: HaDropdown;

  private _overflowLabel!: LabelRegistryEntry;

  private _openingOverflow = false;

  @state() private _selected: string[] = [];

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      locale: FrontendLocaleData,
      config: HassConfig,
      narrow: boolean
    ) => {
      const columns: DataTableColumnContainer<LabelRegistryEntry> = {
        icon: {
          title: "",
          moveable: false,
          showNarrow: true,
          label: localize("ui.panel.config.labels.headers.icon"),
          type: "icon",
          template: (label) =>
            label.icon
              ? html`<ha-icon .icon=${label.icon}></ha-icon>`
              : html`<ha-svg-icon .path=${mdiLabelOutline}></ha-svg-icon>`,
        },
        color: {
          title: "",
          showNarrow: true,
          label: localize("ui.panel.config.labels.headers.color"),
          type: "icon",
          template: (label) => renderLabelColorBadge(label.color ?? undefined),
        },
        name: {
          title: localize("ui.panel.config.labels.headers.name"),
          main: true,
          flex: 2,
          sortable: true,
          filterable: true,
          template: narrow
            ? undefined
            : (label) => html`
                <div>${label.name}</div>
                ${
                  label.description
                    ? html`<div class="secondary">${label.description}</div>`
                    : nothing
                }
              `,
        },
        description: {
          title: localize("ui.panel.config.labels.headers.description"),
          hidden: !narrow,
          filterable: true,
          hideable: true,
        },
        created_at: getCreatedAtTableColumn(localize, locale, config),
        modified_at: getModifiedAtTableColumn(localize, locale, config),
        actions: {
          lastFixed: true,
          title: "",
          label: localize("ui.panel.config.generic.headers.actions"),
          showNarrow: true,
          type: "overflow-menu",
          template: (label) => html`
            <ha-icon-button
              .selectedLabel=${label}
              .label=${localize("ui.common.overflow_menu")}
              .path=${mdiDotsVertical}
              @click=${this._toggleOverflowMenu}
            ></ha-icon-button>
          `,
        },
      };
      return columns;
    }
  );

  private _data = memoizeOne(
    (labels: LabelRegistryEntry[]): LabelRegistryEntry[] =>
      labels.map((label) => ({
        ...label,
      }))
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
    this._overflowLabel = ev.target.selectedLabel;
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

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    this._fetchLabels();
  }

  protected render() {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config"
        .route=${this.route}
        .tabs=${configSections.areas}
        .columns=${this._columns(
          this._i18n.localize,
          this._i18n.locale,
          this._hassConfig!,
          this.narrow
        )}
        .data=${this._data(this._labels)}
        .loading=${this._loading}
        .noDataText=${this._i18n.localize("ui.panel.config.labels.no_labels")}
        has-fab
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
        @row-click=${this._editLabel}
        clickable
        id="label_id"
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
      >
        <ha-icon-button
          slot="toolbar-icon"
          @click=${this._showHelp}
          .label=${this._i18n.localize("ui.common.help")}
          .path=${mdiHelpCircleOutline}
        ></ha-icon-button>
        <ha-assist-chip
          slot="selection-bar"
          .label=${this._i18n.localize("ui.common.delete")}
          .disabled=${!this._selected.length}
          @click=${this._deleteSelected}
        ></ha-assist-chip>
        <ha-button slot="fab" id="fab" size="l" @click=${this._addLabel}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.labels.add_label")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage-data-table>
      <ha-dropdown
        id="overflow-menu"
        @wa-select=${this._handleOverflowAction}
        @wa-after-show=${this._overflowMenuOpened}
        @wa-after-hide=${this._overflowMenuClosed}
      >
        ${NAVIGATION_ACTIONS.map(
          (action) => html`
            <ha-dropdown-item value=${action.value}>
              <ha-svg-icon slot="icon" .path=${action.icon}></ha-svg-icon>
              ${this._i18n.localize(`ui.panel.config.${action.translationKey}`)}
            </ha-dropdown-item>
          `
        )}
        <wa-divider></wa-divider>
        <ha-dropdown-item variant="danger" value="delete">
          <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
          ${this._i18n.localize("ui.common.delete")}
        </ha-dropdown-item>
      </ha-dropdown>
    `;
  }

  private _editLabel(ev: CustomEvent<RowClickedEvent>) {
    const label = this._labels.find((lbl) => lbl.label_id === ev.detail.id);
    this._openDialog(label);
  }

  private _showHelp() {
    showAlertDialog(this, {
      title: this._i18n.localize("ui.panel.config.labels.caption"),
      text: html`
        ${this._i18n.localize("ui.panel.config.labels.introduction")}
        <p>${this._i18n.localize("ui.panel.config.labels.introduction2")}</p>
      `,
    });
  }

  private async _fetchLabels() {
    try {
      this._labels = await fetchLabelRegistry(this._connection.connection);
    } finally {
      this._loading = false;
    }
  }

  private _addLabel() {
    this._openDialog();
  }

  private _openDialog(entry?: LabelRegistryEntry) {
    showLabelDetailDialog(this, {
      entry,
      createEntry: (values) => this._createLabel(values),
      updateEntry: entry
        ? (values) => this._updateLabel(entry, values)
        : undefined,
      removeEntry: entry ? () => this._deleteLabel(entry) : undefined,
    });
  }

  private async _createLabel(
    values: LabelRegistryEntryMutableParams
  ): Promise<LabelRegistryEntry> {
    const newTag = await createLabelRegistryEntry(this._api.callWS, values);
    this._labels = [...this._labels, newTag];
    return newTag;
  }

  private async _updateLabel(
    selectedLabel: LabelRegistryEntry,
    values: Partial<LabelRegistryEntryMutableParams>
  ): Promise<LabelRegistryEntry> {
    const updated = await updateLabelRegistryEntry(
      this._api.callWS,
      selectedLabel.label_id,
      values
    );
    this._labels = this._labels.map((label) =>
      label.label_id === selectedLabel.label_id ? updated : label
    );
    return updated;
  }

  private _handleDeleteLabelClick = () => {
    this._deleteLabel(this._overflowLabel);
  };

  private async _deleteLabel(selectedLabel: LabelRegistryEntry) {
    if (
      !(await showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.labels.confirm_delete_title"
        ),
        text: this._i18n.localize("ui.panel.config.labels.confirm_delete", {
          label: selectedLabel.name || selectedLabel.label_id,
        }),
        dismissText: this._i18n.localize("ui.common.cancel"),
        confirmText: this._i18n.localize("ui.common.delete"),
        destructive: true,
      }))
    ) {
      return false;
    }
    try {
      await deleteLabelRegistryEntry(this._api.callWS, selectedLabel.label_id);
      this._labels = this._labels.filter(
        (label) => label.label_id !== selectedLabel.label_id
      );
      return true;
    } catch (_err: any) {
      return false;
    }
  }

  private _handleSelectionChanged = (
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void => {
    this._selected = ev.detail.value;
  };

  private _deleteSelected = () => {
    let deleteFailed = false;
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.labels.confirm_delete_selected_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.labels.confirm_delete_selected",
        { count: this._selected.length }
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
      action: async () => {
        const results = await Promise.allSettled(
          this._selected.map((labelId) =>
            deleteLabelRegistryEntry(this._api.callWS, labelId)
          )
        );
        const deletedIds = new Set(
          this._selected.filter(
            (_id, index) => results[index].status === "fulfilled"
          )
        );
        this._labels = this._labels.filter(
          (label) => !deletedIds.has(label.label_id)
        );
        deleteFailed = hasRejectedItems(results);
        this._dataTable.clearSelection();
      },
    }).then((confirmed) => {
      if (confirmed && deleteFailed) {
        showAlertDialog(this, {
          title: this._i18n.localize(
            "ui.panel.config.labels.delete_failed_title"
          ),
          text: this._i18n.localize("ui.panel.config.labels.delete_failed"),
        });
      }
    });
  };

  private _handleOverflowAction = (ev: HaDropdownSelectEvent) => {
    const action = ev.detail.item.value;

    if (!action) {
      return;
    }
    switch (action) {
      case "navigate-entities":
        this._navigateConfig("/config/entities");
        break;
      case "navigate-devices":
        this._navigateConfig("/config/devices/dashboard", "&status=disabled");
        break;
      case "navigate-automations":
        this._navigateConfig("/config/automation/dashboard");
        break;
      case "navigate-scenes":
        this._navigateConfig("/config/scene/dashboard");
        break;
      case "navigate-scripts":
        this._navigateConfig("/config/script/dashboard");
        break;
      case "delete":
        this._handleDeleteLabelClick();
        break;
    }
  };

  private _navigateConfig = (path: string, params = "") => {
    navigate(
      `${path}?historyBack=1&label=${this._overflowLabel.label_id}${params}`
    );
  };

  private _handleColumnsChanged(ev: CustomEvent) {
    this._activeColumnOrder = ev.detail.columnOrder;
    this._activeHiddenColumns = ev.detail.hiddenColumns;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-labels": HaConfigLabels;
  }
}
