import type { IFuseOptions } from "fuse.js";
import Fuse from "fuse.js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import type { WindowWithPreloads } from "../../../data/preloads";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../common/translations/localize";
import "../../../components/ha-dialog";
import "../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../components/input/ha-input-search";
import { connectionContext, uiContext } from "../../../data/context";
import { CUSTOM_TYPE_PREFIX } from "../../../data/lovelace_custom_cards";
import {
  getCustomStrategiesForType,
  type CustomStrategyEntry,
} from "../../../data/lovelace_custom_strategies";
import { fetchResources } from "../../../data/lovelace/resource";
import type { LovelaceDashboardStrategyTypeId } from "../../../data/lovelace/config/strategy";
import type {
  LovelaceConfig,
  LovelaceDashboardStrategyConfig,
  LovelaceRawConfig,
} from "../../../data/lovelace/config/types";
import type { HassDialog } from "../../../dialogs/make-dialog-manager";
import { haStyleScrollbar } from "../../../resources/styles";
import type { HomeAssistantConnection } from "../../../types";
import { loadLovelaceResourcesAndWait } from "../../lovelace/common/load-resources";
import { generateDefaultView } from "../../lovelace/views/default-view";
import "./dashboard-card";
import type { NewDashboardDialogParams } from "./show-dialog-new-dashboard";

type DashboardCardSelectionTarget = EventTarget & {
  config?: LovelaceRawConfig;
  strategy?: string;
};

interface Strategy {
  type: string;
  images: { dark: string; light: string };
  name: string;
  description: string;
}

const STRATEGIES = [
  {
    type: "original-states",
    images: {
      light:
        "/static/images/dashboard-options/light/icon-dashboard-overview-legacy.svg",
      dark: "/static/images/dashboard-options/dark/icon-dashboard-overview-legacy.svg",
    },
    name: "ui.panel.config.lovelace.dashboards.dialog_new.strategy.overview-legacy.title",
    description:
      "ui.panel.config.lovelace.dashboards.dialog_new.strategy.overview-legacy.description",
  },
  {
    type: "map",
    images: {
      light: "/static/images/dashboard-options/light/icon-dashboard-map.svg",
      dark: "/static/images/dashboard-options/dark/icon-dashboard-map.svg",
    },
    name: "ui.panel.config.lovelace.dashboards.dialog_new.strategy.map.title",
    description:
      "ui.panel.config.lovelace.dashboards.dialog_new.strategy.map.description",
  },
  {
    type: "iframe",
    images: {
      light:
        "/static/images/dashboard-options/light/icon-dashboard-webpage.svg",
      dark: "/static/images/dashboard-options/dark/icon-dashboard-webpage.svg",
    },
    name: "ui.panel.config.lovelace.dashboards.dialog_new.strategy.iframe.title",
    description:
      "ui.panel.config.lovelace.dashboards.dialog_new.strategy.iframe.description",
  },
] as const satisfies Strategy[];

type LocalizedStrategy = Strategy & {
  localizedName: string;
  localizedDescription: string;
};

@customElement("ha-dialog-new-dashboard")
class DialogNewDashboard extends LitElement implements HassDialog {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: (value) => value?.themes?.darkMode,
  })
  private _darkMode?: boolean;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  @state() private _open = false;

  @state() private _params?: NewDashboardDialogParams;

  @state() private _filter = "";

  @state() private _customStrategies: CustomStrategyEntry[] = [];

  public showDialog(params: NewDashboardDialogParams): void {
    this._open = true;
    this._params = params;
    this._customStrategies = getCustomStrategiesForType("dashboard");
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_params") && this._params) {
      this._loadCustomStrategies();
    }
  }

  public closeDialog() {
    this._open = false;
    return true;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _localizeStrategies = memoizeOne(
    (localize: LocalizeFunc): LocalizedStrategy[] =>
      STRATEGIES.map((strategy) => ({
        ...strategy,
        localizedName: localize(strategy.name as LocalizeKeys),
        localizedDescription: localize(strategy.description as LocalizeKeys),
      }))
  );

  private _generateDefaultConfig = memoizeOne(
    (localize: LocalizeFunc): LovelaceConfig => ({
      views: [generateDefaultView(localize, true)],
    })
  );

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const defaultConfig = this._generateDefaultConfig(this._localize);
    const localizedStrategies = this._localizeStrategies(this._localize);

    return html`
      <ha-dialog
        .open=${this._open}
        flexcontent
        width="large"
        header-title=${this._localize(
          `ui.panel.config.lovelace.dashboards.dialog_new.header`
        )}
        @closed=${this._dialogClosed}
      >
        <div class="content-wrapper">
          <ha-input-search
            appearance="outlined"
            autofocus
            .placeholder=${this._localize(
              `ui.panel.config.lovelace.dashboards.dialog_new.search_dashboards`
            )}
            .value=${this._filter}
            @input=${this._handleSearchChange}
          ></ha-input-search>
          <div class="content ha-scrollbar">
            ${
              this._filter
                ? html`
                    <div class="cards-container">
                      ${this._filterStrategies(
                        localizedStrategies,
                        this._filter
                      ).map(
                        (strategy) => html`
                          <dashboard-card
                            .name=${strategy.localizedName}
                            .description=${strategy.localizedDescription}
                            .img=${
                              this._darkMode
                                ? strategy.images.dark
                                : strategy.images.light
                            }
                            .alt=${strategy.localizedName}
                            @click=${this._selected}
                            .strategy=${strategy.type}
                          ></dashboard-card>
                        `
                      )}
                      ${this._filterCustomStrategies(
                        this._customStrategies,
                        this._filter
                      ).map(
                        (strategy) => html`
                          <dashboard-card
                            .name=${strategy.name || strategy.type}
                            .description=${strategy.description || ""}
                            @click=${this._selected}
                            .strategy=${CUSTOM_TYPE_PREFIX + strategy.type}
                          ></dashboard-card>
                        `
                      )}
                    </div>
                  `
                : html`
                    <div class="cards-container">
                      <dashboard-card
                        .name=${this._localize(
                          `ui.panel.config.lovelace.dashboards.dialog_new.create_empty`
                        )}
                        .description=${this._localize(
                          `ui.panel.config.lovelace.dashboards.dialog_new.create_empty_description`
                        )}
                        .img=${
                          this._darkMode
                            ? "/static/images/dashboard-options/dark/icon-dashboard-new.svg"
                            : "/static/images/dashboard-options/light/icon-dashboard-new.svg"
                        }
                        .alt=${this._localize(
                          `ui.panel.config.lovelace.dashboards.dialog_new.create_empty`
                        )}
                        @click=${this._selected}
                        .config=${defaultConfig}
                      ></dashboard-card>
                    </div>
                    <div class="cards-container">
                      <div class="cards-container-header">
                        ${this._localize(
                          `ui.panel.config.lovelace.dashboards.dialog_new.heading.default`
                        )}
                      </div>
                      ${localizedStrategies.map(
                        (strategy) => html`
                          <dashboard-card
                            .name=${strategy.localizedName}
                            .description=${strategy.localizedDescription}
                            .img=${
                              this._darkMode
                                ? strategy.images.dark
                                : strategy.images.light
                            }
                            .alt=${strategy.localizedName}
                            @click=${this._selected}
                            .strategy=${strategy.type}
                          ></dashboard-card>
                        `
                      )}
                    </div>
                    ${
                      this._customStrategies.length > 0
                        ? html`
                            <div class="cards-container">
                              <div class="cards-container-header">
                                ${this._localize(
                                  `ui.panel.config.lovelace.dashboards.dialog_new.heading.custom`
                                )}
                              </div>
                              ${this._customStrategies.map(
                                (strategy) => html`
                                  <dashboard-card
                                    .name=${strategy.name || strategy.type}
                                    .description=${strategy.description || ""}
                                    @click=${this._selected}
                                    .strategy=${CUSTOM_TYPE_PREFIX + strategy.type}
                                  ></dashboard-card>
                                `
                              )}
                            </div>
                          `
                        : nothing
                    }
                  `
            }
          </div>
        </div>
      </ha-dialog>
    `;
  }

  private _handleSearchChange(ev: HASSDomTargetEvent<HaInputSearch>) {
    this._filter = ev.target.value ?? "";
  }

  private _filterStrategies = memoizeOne(
    (
      strategies: LocalizedStrategy[],
      filter?: string
    ): readonly LocalizedStrategy[] => {
      if (!filter) {
        return strategies;
      }
      const options: IFuseOptions<(typeof strategies)[0]> = {
        keys: ["type", "localizedName", "localizedDescription"],
        isCaseSensitive: false,
        threshold: 0.3,
        ignoreLocation: true,
        minMatchCharLength: Math.min(filter.length, 2),
      };
      const fuse = new Fuse(strategies, options);
      return fuse.search(filter).map((result) => result.item);
    }
  );

  private _filterCustomStrategies = memoizeOne(
    (
      strategies: CustomStrategyEntry[],
      filter?: string
    ): readonly CustomStrategyEntry[] => {
      if (!filter) {
        return strategies;
      }
      const options: IFuseOptions<CustomStrategyEntry> = {
        keys: ["type", "name", "description"],
        isCaseSensitive: false,
        minMatchCharLength: Math.min(filter.length, 2),
        threshold: 0.3,
        ignoreDiacritics: true,
        ignoreLocation: true,
      };
      const fuse = new Fuse(strategies, options);
      return fuse.search(filter).map((result) => result.item);
    }
  );

  private _generateStrategyConfig(
    strategy: string
  ): LovelaceDashboardStrategyConfig {
    return {
      strategy: {
        type: strategy,
      },
    };
  }

  private async _loadCustomStrategies(): Promise<void> {
    const preloadWindow = window as WindowWithPreloads;

    if (!preloadWindow.llResProm) {
      preloadWindow.llResProm = fetchResources(this._connection.connection);
    }

    try {
      const resources = await preloadWindow.llResProm;
      await loadLovelaceResourcesAndWait(resources, this._connection.hassUrl);
    } catch (_err: unknown) {
      preloadWindow.llResProm = undefined;
      this._customStrategies = getCustomStrategiesForType("dashboard");
      return;
    }

    this._customStrategies = getCustomStrategiesForType("dashboard");
  }

  private async _selected(ev: Event) {
    const target = ev.currentTarget as DashboardCardSelectionTarget | null;
    let config: LovelaceRawConfig | undefined;

    if (!target) {
      return;
    }

    let strategyType: LovelaceDashboardStrategyTypeId | undefined;
    if (target.config) {
      config = target.config;
    } else if (target.strategy) {
      strategyType = target.strategy as LovelaceDashboardStrategyTypeId;
      config = this._generateStrategyConfig(target.strategy);
    }

    await this._params?.selectConfig({ config, strategyType });
    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleScrollbar,
      css`
        ha-dialog {
          --dialog-content-padding: 0;
          --dialog-z-index: 6;
          --ha-dialog-min-height: 60vh;
        }
        /* A custom property takes any value, so it can't fall back to the
           declaration before it. */
        @supports (height: 1svh) {
          ha-dialog {
            --ha-dialog-min-height: 60svh;
          }
        }
        ha-dialog::part(body) {
          overflow: hidden;
          min-height: 0;
        }
        .cards-container-header {
          font-size: var(--ha-font-size-l);
          font-weight: var(--ha-font-weight-medium);
          padding: var(--ha-space-3) var(--ha-space-2);
          margin: 0;
          grid-column: 1 / -1;
          position: sticky;
          top: 56px;
          z-index: 1;
          background: linear-gradient(
            90deg,
            var(--ha-dialog-surface-background, var(--mdc-theme-surface, #fff))
              0%,
            #ffffff00 80%
          );
        }
        ha-input-search {
          padding: 0 var(--ha-space-6);
          position: sticky;
          top: 0;
          z-index: 10;
        }
        .cards-container {
          display: grid;
          grid-gap: var(--ha-space-2) var(--ha-space-2);
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          margin-top: var(--ha-space-5);
        }
        .content-wrapper {
          flex: 1;
          min-height: 0;
          display: flex;
          flex-direction: column;
        }
        .content {
          padding: 0 var(--ha-space-6) var(--ha-space-6) var(--ha-space-6);
          flex: 1;
          min-height: 0;
          overflow: auto;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-new-dashboard": DialogNewDashboard;
  }
}
