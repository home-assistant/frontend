import { mdiDelete, mdiPlus } from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../common/decorators/consume";
import { storage } from "../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type {
  DataTableColumnContainer,
  SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/ha-button";
import "../../../components/ha-help-tooltip";
import "../../../components/ha-icon-overflow-menu";
import "../../../components/ha-svg-icon";
import type { ApplicationCredential } from "../../../data/application_credential";
import {
  deleteApplicationCredential,
  fetchApplicationCredentials,
} from "../../../data/application_credential";
import { apiContext, internationalizationContext } from "../../../data/context";
import { domainToName } from "../../../data/integration";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
  Route,
} from "../../../types";
import { configSections } from "../config-sections";
import { showAddApplicationCredentialDialog } from "./show-dialog-add-application-credential";

@customElement("ha-config-application-credentials")
export class HaConfigApplicationCredentials extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() public _applicationCredentials: ApplicationCredential[] = [];

  @state() private _loading = true;

  @state() private _loadFailed = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _selected: string[] = [];

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  private _tableSettings = new DataTableSettingsController(this, {
    search: "application-credentials-table-search",
    sorting: "application-credentials-table-sort",
  });

  @storage({
    key: "application-credentials-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "application-credentials-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer => {
      const columns: DataTableColumnContainer<ApplicationCredential> = {
        name: {
          title: localize(
            "ui.panel.config.application_credentials.picker.headers.name"
          ),
          main: true,
          sortable: true,
          filterable: true,
          direction: "asc",
          flex: 2,
        },
        client_id: {
          title: localize(
            "ui.panel.config.application_credentials.picker.headers.client_id"
          ),
          filterable: true,
        },
        localizedDomain: {
          title: localize(
            "ui.panel.config.application_credentials.picker.headers.application"
          ),
          sortable: true,
          filterable: true,
          urlName: "integration",
        },
        actions: {
          lastFixed: true,
          title: "",
          label: localize("ui.panel.config.generic.headers.actions"),
          type: "overflow-menu",
          showNarrow: true,
          template: (credential) => html`
            <ha-icon-overflow-menu
              narrow
              .items=${[
                {
                  path: mdiDelete,
                  warning: true,
                  label: localize("ui.common.delete"),
                  action: () => this._deleteCredential(credential),
                },
              ]}
            >
            </ha-icon-overflow-menu>
          `,
        },
      };

      return columns;
    }
  );

  private _getApplicationCredentials = memoizeOne(
    (applicationCredentials: ApplicationCredential[], localize: LocalizeFunc) =>
      applicationCredentials.map((credential) => ({
        ...credential,
        localizedDomain: domainToName(localize, credential.domain),
      }))
  );

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    this._loadTranslations();
    this._fetchApplicationCredentials();
  }

  protected render() {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config"
        .tabs=${configSections.devices}
        .columns=${this._columns(this._i18n.localize)}
        .loading=${this._loading}
        .data=${this._getApplicationCredentials(
          this._applicationCredentials,
          this._i18n.localize
        )}
        .loadError=${
          this._loadFailed
            ? this._i18n.localize(
                "ui.panel.config.application_credentials.picker.load_failed"
              )
            : undefined
        }
        @retry-load=${this._retryFetchApplicationCredentials}
        has-fab
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
      >
        <div class="header-btns" slot="selection-bar">
          ${
            !this.narrow
              ? html`
                  <ha-button
                    appearance="plain"
                    size="s"
                    @click=${this._deleteSelected}
                    variant="danger"
                    >${this._i18n.localize(
                      "ui.panel.config.application_credentials.picker.remove_selected.button"
                    )}</ha-button
                  >
                `
              : html`
                  <ha-icon-button
                    class="warning"
                    id="remove-btn"
                    @click=${this._deleteSelected}
                    .path=${mdiDelete}
                    .label=${this._i18n.localize("ui.common.remove")}
                  ></ha-icon-button>
                  <ha-help-tooltip
                    .label=${this._i18n.localize(
                      "ui.panel.config.application_credentials.picker.remove_selected.button"
                    )}
                  >
                  </ha-help-tooltip>
                `
          }
        </div>
        <ha-button slot="fab" size="l" @click=${this._addApplicationCredential}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize(
            "ui.panel.config.application_credentials.picker.add_application_credential"
          )}
        </ha-button>
      </hass-tabs-subpage-data-table>
    `;
  }

  private _handleSelectionChanged(
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void {
    this._selected = ev.detail.value;
  }

  private _deleteCredential = async (credential) => {
    const confirm = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        `ui.panel.config.application_credentials.picker.remove.confirm_title`
      ),
      text: this._i18n.localize(
        "ui.panel.config.application_credentials.picker.remove_selected.confirm_text"
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
    });
    if (!confirm) {
      return;
    }
    await deleteApplicationCredential(this._api.callWS, credential.id);
    await this._fetchApplicationCredentials();
  };

  private _deleteSelected() {
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        `ui.panel.config.application_credentials.picker.remove_selected.confirm_title`,
        { number: this._selected.length }
      ),
      text: this._i18n.localize(
        "ui.panel.config.application_credentials.picker.remove_selected.confirm_text"
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
      confirm: async () => {
        try {
          await Promise.all(
            this._selected.map(async (applicationCredential) => {
              await deleteApplicationCredential(
                this._api.callWS,
                applicationCredential
              );
            })
          );
        } catch (err: any) {
          showAlertDialog(this, {
            title: this._i18n.localize(
              "ui.panel.config.application_credentials.picker.remove_selected.error_title"
            ),
            text: err.message,
          });
          return;
        }
        this._dataTable.clearSelection();
        await this._fetchApplicationCredentials();
      },
    });
  }

  private async _loadTranslations() {
    await this._i18n.loadBackendTranslation("title", undefined, true);
  }

  private async _fetchApplicationCredentials() {
    try {
      this._applicationCredentials = await fetchApplicationCredentials(
        this._api.callWS
      );
      this._loadFailed = false;
    } catch {
      this._loadFailed = true;
    } finally {
      this._loading = false;
    }
  }

  private _retryFetchApplicationCredentials() {
    this._loading = true;
    this._fetchApplicationCredentials();
  }

  private _addApplicationCredential() {
    showAddApplicationCredentialDialog(this, {
      applicationCredentialAddedCallback: async (
        applicationCredential: ApplicationCredential
      ) => {
        if (applicationCredential) {
          this._applicationCredentials = [
            ...this._applicationCredentials,
            applicationCredential,
          ];
        }
      },
    });
  }

  private _handleColumnsChanged(ev: CustomEvent) {
    this._activeColumnOrder = ev.detail.columnOrder;
    this._activeHiddenColumns = ev.detail.hiddenColumns;
  }

  static styles = css`
    .table-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      height: 56px;
      background-color: var(--mdc-text-field-fill-color, whitesmoke);
      border-bottom: 1px solid
        var(--mdc-text-field-idle-line-color, rgba(0, 0, 0, 0.42));
      box-sizing: border-box;
    }
    .header-toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: var(--secondary-text-color);
      position: relative;
      top: -4px;
    }
    .selected-txt {
      font-weight: var(--ha-font-weight-bold);
      padding-left: 16px;
      padding-inline-start: 16px;
      direction: var(--direction);
    }
    .table-header .selected-txt {
      margin-top: 20px;
    }
    .header-toolbar .selected-txt {
      font-size: var(--ha-font-size-l);
    }
    .header-toolbar .header-btns {
      margin-right: -12px;
      margin-inline-end: -12px;
      margin-inline-start: initial;
    }
    .header-btns {
      display: flex;
    }
    .header-btns > ha-button,
    .header-btns > ha-icon-button {
      margin: 8px;
    }
    .warning {
      --mdc-theme-primary: var(--error-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-application-credentials": HaConfigApplicationCredentials;
  }
}
