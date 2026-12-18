import { mdiDelete, mdiPlus, mdiRefresh } from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import type { ContextType } from "@lit/context";
import memoize from "memoize-one";
import { DataTableSettingsController } from "../../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../../common/decorators/consume";
import { stringCompare } from "../../../../common/string/compare";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
} from "../../../../components/data-table/ha-data-table";
import "../../../../components/ha-card";
import "../../../../components/ha-button";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../../data/context";
import type {
  LovelaceInfo,
  LovelaceResource,
} from "../../../../data/lovelace/resource";
import {
  createResource,
  deleteResource,
  fetchLovelaceInfo,
  fetchResources,
  updateResource,
} from "../../../../data/lovelace/resource";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import "../../../../layouts/hass-loading-screen";
import "../../../../layouts/hass-subpage";
import "../../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
  HomeAssistantInternationalization,
  Route,
} from "../../../../types";
import { loadLovelaceResources } from "../../../lovelace/common/load-resources";
import { lovelaceResourcesTabs } from "../ha-config-lovelace";
import { showResourceDetailDialog } from "./show-dialog-lovelace-resource-detail";
import { storage } from "../../../../common/decorators/storage";
import { renderAddShortcutTooltip } from "../../../../mixins/keyboard-shortcut-mixin";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";

@customElement("ha-config-lovelace-resources")
export class HaConfigLovelaceResources extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _resources: LovelaceResource[] = [];

  @state() private _loaded = false;

  @state() private _lovelaceInfo?: LovelaceInfo;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => Boolean(value?.config?.safe_mode),
  })
  private _safeMode = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  private _tableSettings = new DataTableSettingsController(this, {
    search: "lovelace-resources-table-search",
    sorting: "lovelace-resources-table-sort",
  });

  @storage({
    key: "lovelace-resources-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "lovelace-resources-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  private _columns = memoize(
    (
      _language,
      localize: LocalizeFunc
    ): DataTableColumnContainer<LovelaceResource> => ({
      url: {
        main: true,
        title: localize(
          "ui.panel.config.lovelace.resources.picker.headers.url"
        ),
        sortable: true,
        filterable: true,
        direction: "asc",
        flex: 2,
        forceLTR: true,
      },
      type: {
        title: localize(
          "ui.panel.config.lovelace.resources.picker.headers.type"
        ),
        sortable: true,
        filterable: true,
        template: (resource) => html`
          ${
            localize(
              `ui.panel.config.lovelace.resources.types.${resource.type}`
            ) || resource.type
          }
        `,
      },
      delete: {
        title: "",
        label: localize(
          "ui.panel.config.lovelace.resources.picker.headers.delete"
        ),
        type: "icon-button",
        minWidth: "48px",
        maxWidth: "48px",
        showNarrow: true,
        template: (resource) =>
          html`<ha-icon-button
            @click=${this._removeResource}
            .label=${localize("ui.common.delete")}
            .path=${mdiDelete}
            .resource=${resource}
          ></ha-icon-button>`,
      },
    })
  );

  protected render(): TemplateResult {
    if (!this._loaded) {
      return html` <hass-loading-screen></hass-loading-screen> `;
    }

    if (this._safeMode) {
      return html`
        <hass-subpage
          .narrow=${this.narrow}
          back-path="/config"
          .header=${this._i18n.localize(
            "ui.panel.config.lovelace.resources.caption"
          )}
        >
          <div class="content">
            <ha-card outlined>
              <div class="card-content">
                <h2>
                  ${this._i18n.localize(
                    "ui.panel.config.lovelace.resources.unavailable"
                  )}
                </h2>
                <p>
                  ${this._i18n.localize(
                    "ui.panel.config.lovelace.resources.unavailable_safe_mode"
                  )}
                </p>
              </div>
            </ha-card>
          </div>
        </hass-subpage>
      `;
    }

    const isYamlMode = this._lovelaceInfo?.resource_mode === "yaml";

    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config/lovelace/dashboards"
        .tabs=${lovelaceResourcesTabs}
        .columns=${this._columns(this._i18n.language, this._i18n.localize)}
        .data=${this._resources}
        .noDataText=${this._i18n.localize(
          "ui.panel.config.lovelace.resources.picker.no_resources"
        )}
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
        @row-click=${this._editResource}
        has-fab
        clickable
      >
        ${
          isYamlMode
            ? html`
                <ha-icon-button
                  slot="toolbar-icon"
                  .label=${this._i18n.localize(
                    "ui.panel.config.lovelace.resources.reload_resources"
                  )}
                  .path=${mdiRefresh}
                  @click=${this._handleReloadResources}
                ></ha-icon-button>
              `
            : ""
        }
        <ha-button slot="fab" id="fab" size="l" @click=${this._addResource}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize(
            "ui.panel.config.lovelace.resources.picker.add_resource"
          )}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage-data-table>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._fetchData();
  }

  private async _fetchData() {
    const [resources, lovelaceInfo] = await Promise.all([
      fetchResources(this._connection.connection),
      fetchLovelaceInfo(this._api.callWS),
    ]);
    this._resources = resources;
    this._lovelaceInfo = lovelaceInfo;
    this._loaded = true;
  }

  private _editResource(ev: CustomEvent) {
    if (this._lovelaceInfo?.resource_mode !== "storage") {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.lovelace.resources.cant_edit_yaml"
        ),
      });
      return;
    }
    const id = (ev.detail as RowClickedEvent).id;
    const resource = this._resources.find((res) => res.id === id);
    this._openDialog(resource);
  }

  private _addResource() {
    if (this._lovelaceInfo?.resource_mode !== "storage") {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.lovelace.resources.cant_edit_yaml"
        ),
      });
      return;
    }
    this._openDialog();
  }

  private async _openDialog(resource?: LovelaceResource): Promise<void> {
    showResourceDetailDialog(this, {
      resource,
      createResource: async (values) => {
        const created = await createResource(this._api.callWS, values);
        this._resources = this._resources!.concat(created).sort((res1, res2) =>
          stringCompare(res1.url, res2.url, this._i18n.locale.language)
        );
        loadLovelaceResources([created], this._connection.hassUrl);
      },
      updateResource: async (values) => {
        const updated = await updateResource(
          this._api.callWS,
          resource!.id,
          values
        );
        this._resources = this._resources!.map((res) =>
          res === resource ? updated : res
        );
        loadLovelaceResources([updated], this._connection.hassUrl);
      },
    });
  }

  private _removeResource = async (event: any) => {
    if (this._lovelaceInfo?.resource_mode !== "storage") {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.lovelace.resources.cant_edit_yaml"
        ),
      });
      return false;
    }

    const resource = event.currentTarget.resource as LovelaceResource;

    if (
      !(await showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.lovelace.resources.confirm_delete_title"
        ),
        text: this._i18n.localize(
          "ui.panel.config.lovelace.resources.confirm_delete_text",
          { url: resource.url }
        ),
        dismissText: this._i18n.localize("ui.common.cancel"),
        confirmText: this._i18n.localize("ui.common.delete"),
        destructive: true,
      }))
    ) {
      return false;
    }

    try {
      await deleteResource(this._api.callWS, resource.id);
      this._resources = this._resources!.filter(({ id }) => id !== resource.id);
      showConfirmationDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.lovelace.resources.refresh_header"
        ),
        text: this._i18n.localize(
          "ui.panel.config.lovelace.resources.refresh_body"
        ),
        confirmText: this._i18n.localize("ui.common.refresh"),
        dismissText: this._i18n.localize("ui.common.not_now"),
        confirm: () => location.reload(),
      });
      return true;
    } catch (_err: any) {
      return false;
    }
  };

  private _handleColumnsChanged(ev: CustomEvent) {
    this._activeColumnOrder = ev.detail.columnOrder;
    this._activeHiddenColumns = ev.detail.hiddenColumns;
  }

  private _handleReloadResources() {
    this._api.callService("lovelace", "reload_resources");
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.lovelace.resources.reload_refresh_header"
      ),
      text: this._i18n.localize(
        "ui.panel.config.lovelace.resources.reload_refresh_body"
      ),
      confirmText: this._i18n.localize("ui.common.refresh"),
      dismissText: this._i18n.localize("ui.common.not_now"),
      confirm: () => location.reload(),
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .content {
          padding: 28px var(--ha-content-gutter) 0;
          max-width: var(--ha-content-width-narrow);
          margin: 0 auto;
        }
        h2 {
          margin-top: 0;
          margin-bottom: 12px;
        }
        p {
          margin: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-lovelace-resources": HaConfigLovelaceResources;
  }
}
