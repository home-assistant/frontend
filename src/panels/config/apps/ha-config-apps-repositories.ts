import { mdiDelete, mdiDeleteOff, mdiPlus } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { fireEvent } from "../../../common/dom/fire_event";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/data-table/ha-data-table";
import type { DataTableColumnContainer } from "../../../components/data-table/ha-data-table";
import "../../../components/ha-button";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/ha-tooltip";
import type {
  HassioAddonInfo,
  HassioAddonRepository,
  HassioAddonsInfo,
} from "../../../data/hassio/addon";
import { apiContext, internationalizationContext } from "../../../data/context";
import { fetchHassioAddonsInfo } from "../../../data/hassio/addon";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import {
  addStoreRepository,
  fetchStoreRepositories,
  removeStoreRepository,
} from "../../../data/supervisor/store";
import {
  showAlertDialog,
  showConfirmationDialog,
  showPromptDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-error-screen";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-subpage";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
  Route,
} from "../../../types";

interface RepositoryRowData {
  slug: string;
  name: string;
  maintainer: string;
  url: string;
}

@customElement("ha-config-apps-repositories")
export class HaConfigAppsRepositories extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _repositories?: HassioAddonRepository[];

  @state() private _addon?: HassioAddonsInfo;

  @state() private _error?: string;

  protected firstUpdated() {
    this._loadData();
  }

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      usedRepositories: string[]
    ): DataTableColumnContainer<RepositoryRowData> => ({
      name: {
        title: localize("ui.panel.config.apps.store.repositories"),
        main: true,
        sortable: true,
        filterable: true,
        direction: "asc" as const,
        flex: 2,
      },
      maintainer: {
        title: localize("ui.panel.config.apps.repositories.maintainer"),
        sortable: true,
        filterable: true,
        flex: 1,
      },
      url: {
        title: localize("ui.panel.config.apps.repositories.url"),
        sortable: true,
        filterable: true,
        flex: 2,
      },
      actions: {
        title: "",
        label: localize("ui.panel.config.apps.repositories.remove"),
        type: "icon-button",
        showNarrow: true,
        lastFixed: true,
        template: (row) => {
          const used = usedRepositories.includes(row.slug);
          return html`
            <ha-tooltip .for="delete-btn-${row.slug}">
              ${localize(
                used
                  ? "ui.panel.config.apps.repositories.used"
                  : "ui.panel.config.apps.repositories.remove"
              )}
            </ha-tooltip>
            <ha-icon-button
              .id="delete-btn-${row.slug}"
              .disabled=${used}
              .slug=${row.slug}
              .path=${used ? mdiDeleteOff : mdiDelete}
              .label=${localize("ui.panel.config.apps.repositories.remove")}
              hide-title
              @click=${this._removeRepository}
              class="delete"
            ></ha-icon-button>
          `;
        },
      },
    })
  );

  private _filteredRepositories = memoizeOne(
    (repos: HassioAddonRepository[], language: string) =>
      repos
        .filter(
          (repo) =>
            repo.slug !== "core" &&
            repo.slug !== "local" &&
            repo.slug !== "a0d7b954" &&
            repo.slug !== "5c53de3b" &&
            repo.slug !== "d5369777"
        )
        .sort((a, b) => caseInsensitiveStringCompare(a.name, b.name, language))
  );

  private _filteredUsedRepositories = memoizeOne(
    (repos: HassioAddonRepository[], addons: HassioAddonInfo[]) =>
      repos
        .filter((repo) =>
          addons.some((addon) => addon.repository === repo.slug)
        )
        .map((repo) => repo.slug)
  );

  private _data = memoizeOne(
    (repos: HassioAddonRepository[]): RepositoryRowData[] =>
      repos.map((repo) => ({
        slug: repo.slug,
        name: repo.name,
        maintainer: repo.maintainer,
        url: repo.url,
      }))
  );

  protected render() {
    if (this._error) {
      return html`
        <hass-error-screen .error=${this._error}></hass-error-screen>
      `;
    }

    if (!this._repositories || !this._addon) {
      return html`
        <hass-loading-screen .narrow=${this.narrow}></hass-loading-screen>
      `;
    }

    const repositories = this._filteredRepositories(
      this._repositories,
      this._i18n.locale.language
    );
    const usedRepositories = this._filteredUsedRepositories(
      repositories,
      this._addon.addons
    );

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config/apps/available"
        .header=${this._i18n.localize("ui.panel.config.apps.store.repositories")}
      >
        <ha-data-table
          .columns=${this._columns(this._i18n.localize, usedRepositories)}
          .data=${this._data(repositories)}
          .noDataText=${this._i18n.localize(
            "ui.panel.config.apps.repositories.no_repositories"
          )}
          id="slug"
          has-fab
        ></ha-data-table>
        <ha-button size="l" @click=${this._showAddRepositoryDialog}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.apps.repositories.add")}
        </ha-button>
      </hass-subpage>
    `;
  }

  private async _showAddRepositoryDialog() {
    showPromptDialog(this, {
      title: this._i18n.localize("ui.panel.config.apps.repositories.add_title"),
      inputLabel: this._i18n.localize("ui.panel.config.apps.repositories.url"),
      inputType: "url",
      confirmText: this._i18n.localize("ui.panel.config.apps.repositories.add"),
      action: async (url) => {
        try {
          await addStoreRepository(this._api.callWS, url!);
          await this._loadData();
          fireEvent(this, "apps-collection-refresh", { collection: "store" });
        } catch (err: any) {
          showAlertDialog(this, {
            text: extractApiErrorMessage(err, this._i18n.localize),
          });
          throw err;
        }
      },
    });
  }

  private _removeRepository = async (ev: Event) => {
    const slug = (ev.currentTarget as any).slug;
    const repo = this._repositories?.find((r) => r.slug === slug);

    showConfirmationDialog(this, {
      title: this._i18n.localize("ui.panel.config.apps.repositories.remove"),
      text: this._i18n.localize(
        "ui.panel.config.apps.repositories.confirm_remove",
        { name: repo?.name || slug }
      ),
      destructive: true,
      confirmText: this._i18n.localize(
        "ui.panel.config.apps.repositories.remove"
      ),
      action: async () => {
        try {
          await removeStoreRepository(this._api.callWS, slug);
          await this._loadData();
          fireEvent(this, "apps-collection-refresh", { collection: "store" });
        } catch (err: any) {
          showAlertDialog(this, {
            text: extractApiErrorMessage(err, this._i18n.localize),
          });
          throw err;
        }
      },
    });
  };

  private async _loadData(): Promise<void> {
    try {
      const [repositories, addon] = await Promise.all([
        fetchStoreRepositories(this._api.callWS),
        fetchHassioAddonsInfo(this._api.callWS),
      ]);
      this._repositories = repositories;
      this._addon = addon;
    } catch (err: any) {
      this._error = extractApiErrorMessage(err, this._i18n.localize);
    }
  }

  static styles: CSSResultGroup = css`
    :host {
      display: block;
      height: 100%;
    }
    ha-data-table {
      width: 100%;
      height: 100%;
      --data-table-border-width: 0;
    }
    ha-icon-button.delete {
      color: var(--error-color);
    }
    ha-button[size="l"] {
      position: fixed;
      right: calc(var(--ha-space-4) + var(--safe-area-inset-right));
      bottom: calc(var(--ha-space-4) + var(--safe-area-inset-bottom));
      inset-inline-end: calc(var(--ha-space-4) + var(--safe-area-inset-right));
      inset-inline-start: initial;
      z-index: 1;
      --ha-button-box-shadow: var(--ha-box-shadow-l);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-apps-repositories": HaConfigAppsRepositories;
  }
}
