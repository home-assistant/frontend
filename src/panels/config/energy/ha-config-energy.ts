import "../../../layouts/hass-error-screen";
import {
  mdiDotsVertical,
  mdiDownload,
  mdiEye,
  mdiEyeOff,
  mdiFire,
  mdiRadiator,
  mdiLightningBolt,
  mdiViewDashboardEdit,
  mdiWater,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { cache } from "lit/directives/cache";
import { keyed } from "lit/directives/keyed";
import { consume } from "../../../common/decorators/consume";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { navigate } from "../../../common/navigate";
import type {
  EnergyPreferencesValidation,
  EnergyInfo,
  EnergyPreferences,
  FixedCostType,
} from "../../../data/energy";
import {
  getEnergyPreferenceValidation,
  getEnergyInfo,
  getEnergyPreferences,
  getReferencedStatisticIds,
} from "../../../data/energy";
import {
  apiContext,
  configContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../../data/context";
import type { StatisticsMetaData } from "../../../data/recorder";
import { getStatisticMetadata } from "../../../data/recorder";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-tabs-subpage";
import { haStyle } from "../../../resources/styles";
import type { Route } from "../../../types";
import "../../../components/ha-alert";
import "./components/ha-energy-device-settings";
import "./components/ha-energy-device-settings-water-gas-heat";
import "./components/ha-energy-fixed-cost-settings";
import "./components/ha-energy-grid-settings";
import "./components/ha-energy-solar-settings";
import "./components/ha-energy-home-settings";
import "./components/ha-energy-battery-settings";
import "./components/ha-energy-gas-settings";
import "./components/ha-energy-heat-settings";
import "./components/ha-energy-water-settings";
import "./components/ha-energy-suggestions";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-svg-icon";
import { fileDownload } from "../../../util/file_download";
import { showToast } from "../../../util/toast";
import type { PageNavigation } from "../../../layouts/hass-tabs-subpage";
import { showEnergyCustomiseDialog } from "./dialogs/show-dialog-energy-customise";

const INITIAL_CONFIG: EnergyPreferences = {
  energy_sources: [],
  device_consumption: [],
  device_consumption_water: [],
  device_consumption_gas: [],
  device_consumption_heat: [],
  fixed_costs: [],
};

const TABS: PageNavigation[] = [
  {
    path: "/config/energy/electricity",
    translationKey: "ui.panel.config.energy.tabs.electricity",
    iconPath: mdiLightningBolt,
    iconColor: "#F1C447",
  },
  {
    path: "/config/energy/gas",
    translationKey: "ui.panel.config.energy.tabs.gas",
    iconPath: mdiFire,
    iconColor: "#F1C447",
  },
  {
    path: "/config/energy/water",
    translationKey: "ui.panel.config.energy.tabs.water",
    iconPath: mdiWater,
    iconColor: "#F1C447",
  },
  {
    path: "/config/energy/heat",
    translationKey: "ui.panel.config.energy.tabs.heat",
    iconPath: mdiRadiator,
    iconColor: "#F1C447",
  },
];

// Editor pages are at <tab>/<kind>/<key>, with `new` as the key of a new item
const EDITOR_KINDS: Record<string, string[]> = {
  electricity: ["grid", "solar", "home", "battery", "device", "fixed_cost"],
  gas: ["gas", "device", "fixed_cost"],
  heat: ["heat", "device", "fixed_cost"],
  water: ["water", "device", "fixed_cost"],
};

const FIXED_COST_TYPES: Record<string, FixedCostType> = {
  electricity: "grid",
  gas: "gas",
  heat: "heat",
  water: "water",
};

@customElement("ha-config-energy")
class HaConfigEnergy extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public route!: Route;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state() private _info?: EnergyInfo;

  @state() private _preferences?: EnergyPreferences;

  @state() private _validationResult?: EnergyPreferencesValidation;

  @state() private _error?: string;

  @state() private _statsMetadata?: Record<string, StatisticsMetaData>;

  // Dismissed meters on the current tab, as counted by the suggestions card
  @state() private _dismissedSuggestions = 0;

  @state() private _showDismissedSuggestions = false;

  private get _currTab(): string {
    return this.route.path.split("/")[1] || "electricity";
  }

  protected willUpdate(changedProperties: PropertyValues<this>) {
    if (changedProperties.has("route")) {
      const [, tab, kind, ...key] = this.route.path.split("/");
      const oldTab = changedProperties.get("route")?.path.split("/")[1];
      if (oldTab !== undefined && oldTab !== tab) {
        this._showDismissedSuggestions = false;
      }
      if (!tab || !TABS.some((t) => t.path.endsWith(`/${tab}`))) {
        navigate(`${this.route.prefix}/electricity${location.search}`, {
          replace: true,
          keepDialogs: true,
        });
      } else if (
        kind &&
        (!key.join("/") || !EDITOR_KINDS[tab].includes(kind))
      ) {
        navigate(`${this.route.prefix}/${tab}${location.search}`, {
          replace: true,
          keepDialogs: true,
        });
      }
    }
  }

  protected firstUpdated() {
    this._fetchConfig();
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this._preferences && !this._error) {
      return html`<hass-loading-screen
        .narrow=${this.narrow}
      ></hass-loading-screen>`;
    }

    if (this._error) {
      return html`<hass-error-screen
        .narrow=${this.narrow}
        .error=${this._error}
      ></hass-error-screen>`;
    }

    const [, , kind, ...key] = this.route.path.split("/");
    if (kind) {
      // The page labels statistics with their metadata
      return this._statsMetadata
        ? this._renderEditorPage(kind, decodeURIComponent(key.join("/")))
        : html`<hass-loading-screen
            .narrow=${this.narrow}
          ></hass-loading-screen>`;
    }

    return html`
      <hass-tabs-subpage
        back-path="/config/lovelace/dashboards"
        .route=${this.route}
        .tabs=${TABS}
      >
        <div slot="toolbar-icon" class="toolbar-icons">
          <ha-icon-button
            .path=${mdiViewDashboardEdit}
            .label=${this._i18n.localize(
              "ui.panel.config.energy.customise.toolbar_action"
            )}
            @click=${this._customise}
          ></ha-icon-button>
          <ha-icon-button
            .path=${mdiDownload}
            .label=${this._i18n.localize(
              "ui.panel.config.devices.download_diagnostics"
            )}
            @click=${this._downloadDiagnostics}
          ></ha-icon-button>
          ${
            this._dismissedSuggestions && this._currTab !== "heat"
              ? html`<ha-dropdown
                  @wa-select=${this._toggleDismissedSuggestions}
                >
                  <ha-icon-button
                    slot="trigger"
                    .label=${this._i18n.localize("ui.common.menu")}
                    .path=${mdiDotsVertical}
                  ></ha-icon-button>
                  <ha-dropdown-item value="toggle_dismissed">
                    <ha-svg-icon
                      slot="icon"
                      .path=${this._showDismissedSuggestions ? mdiEyeOff : mdiEye}
                    ></ha-svg-icon>
                    ${
                      this._showDismissedSuggestions
                        ? this._i18n.localize(
                            "ui.panel.config.energy.suggestions.hide_dismissed"
                          )
                        : this._i18n.localize(
                            "ui.panel.config.energy.suggestions.show_dismissed",
                            { count: this._dismissedSuggestions }
                          )
                    }
                  </ha-dropdown-item>
                </ha-dropdown>`
              : nothing
          }
        </div>
        <ha-alert>
          ${this._i18n.localize("ui.panel.config.energy.new_device_info")}
        </ha-alert>
        <div class="content">
          ${
            this._currTab === "heat"
              ? nothing
              : html`<ha-energy-suggestions
                  .preferences=${this._preferences!}
                  .listPath=${`${this.route.prefix}/${this._currTab}`}
                  .tab=${this._currTab}
                  .showDismissed=${this._showDismissedSuggestions}
                  @energy-suggestions-dismissed-count=${this._dismissedSuggestionsChanged}
                ></ha-energy-suggestions>`
          }
          ${cache(this._renderTabContent())}
        </div>
      </hass-tabs-subpage>
    `;
  }

  private _renderTabContent(): TemplateResult | typeof nothing {
    const listPath = `${this.route.prefix}/${this._currTab}`;
    switch (this._currTab) {
      case "electricity":
        return html`
          <ha-energy-grid-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-grid-settings>
          ${this._renderFixedCostSettings("grid", listPath)}
          <ha-energy-solar-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            .info=${this._info}
            @value-changed=${this._prefsChanged}
          ></ha-energy-solar-settings>
          <ha-energy-home-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-home-settings>
          <ha-energy-battery-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-battery-settings>
          <ha-energy-device-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings>
        `;
      case "heat":
        return html`
          <ha-energy-heat-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-heat-settings>
          ${this._renderFixedCostSettings("heat", listPath)}
          <ha-energy-device-settings-water-gas-heat
            .resource=${"heat"}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings-water-gas-heat>
        `;
      case "gas":
        return html`
          <ha-energy-gas-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-gas-settings>
          ${this._renderFixedCostSettings("gas", listPath)}
          <ha-energy-device-settings-water-gas-heat
            .resource=${"gas"}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings-water-gas-heat>
        `;
      case "water":
        return html`
          <ha-energy-water-settings
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-water-settings>
          ${this._renderFixedCostSettings("water", listPath)}
          <ha-energy-device-settings-water-gas-heat
            .resource=${"water"}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings-water-gas-heat>
        `;
      default:
        return nothing;
    }
  }

  private _renderFixedCostSettings(type: FixedCostType, listPath: string) {
    const prefs = this._preferences!;
    // The dashboard only shows fixed costs next to a source of their type,
    // without one the card stays so existing costs can be deleted
    if (
      !prefs.energy_sources.some((source) => source.type === type) &&
      !prefs.fixed_costs.some((cost) => cost.type === type)
    ) {
      return nothing;
    }
    return html`<ha-energy-fixed-cost-settings
      .type=${type}
      .preferences=${prefs}
      .listPath=${listPath}
      .validationResult=${this._validationResult}
      @value-changed=${this._prefsChanged}
    ></ha-energy-fixed-cost-settings>`;
  }

  private _renderEditorPage(kind: string, key: string) {
    const listPath = `${this.route.prefix}/${this._currTab}`;
    switch (`${this._currTab}/${kind}`) {
      case "electricity/grid":
        return html`<ha-energy-grid-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-grid-settings>`;
      case "electricity/solar":
        return html`<ha-energy-solar-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .info=${this._info}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-solar-settings>`;
      case "electricity/home":
        return html`<ha-energy-home-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-home-settings>`;
      case "electricity/battery":
        return html`<ha-energy-battery-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-battery-settings>`;
      case "electricity/device":
        return html`<ha-energy-device-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-device-settings>`;
      case "heat/heat":
        return html`<ha-energy-heat-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-heat-settings>`;
      case "gas/gas":
        return html`<ha-energy-gas-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-gas-settings>`;
      case "water/water":
        return html`<ha-energy-water-settings
          class="editor-page"
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-water-settings>`;
      case "gas/device":
      case "water/device":
      case "heat/device":
        return keyed(
          this._currTab,
          html`<ha-energy-device-settings-water-gas-heat
            class="editor-page"
            .narrow=${this.narrow}
            .resource=${this._currTab}
            .preferences=${this._preferences!}
            .statsMetadata=${this._statsMetadata}
            .listPath=${listPath}
            .editKey=${key}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings-water-gas-heat>`
        );
      case "electricity/fixed_cost":
      case "gas/fixed_cost":
      case "heat/fixed_cost":
      case "water/fixed_cost":
        return html`<ha-energy-fixed-cost-settings
          class="editor-page"
          .narrow=${this.narrow}
          .type=${FIXED_COST_TYPES[this._currTab]}
          .preferences=${this._preferences!}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-fixed-cost-settings>`;
      default:
        return nothing;
    }
  }

  private async _fetchConfig() {
    this._error = undefined;

    const validationPromise = getEnergyPreferenceValidation(
      this._api.callWS,
      this._i18n.loadBackendTranslation
    );
    const energyInfoPromise = await getEnergyInfo(this._api.callWS);
    try {
      this._preferences = await getEnergyPreferences(this._api.callWS);
    } catch (err: any) {
      if (err.code === "not_found") {
        this._preferences = INITIAL_CONFIG;
      } else {
        this._error = err.message;
      }
    }
    try {
      this._validationResult = await validationPromise;
    } catch (err: any) {
      this._error = err.message;
    }
    this._info = await energyInfoPromise;
    try {
      await this._fetchMetaData();
    } catch (err: any) {
      this._error = err.message;
    }
  }

  private async _prefsChanged(ev: CustomEvent) {
    this._preferences = ev.detail.value;
    this._validationResult = undefined;
    try {
      this._validationResult = await getEnergyPreferenceValidation(
        this._api.callWS,
        this._i18n.loadBackendTranslation
      );
    } catch (err: any) {
      this._error = err.message;
    }
    this._info = await getEnergyInfo(this._api.callWS);
    await this._fetchMetaData();
  }

  private async _fetchMetaData() {
    if (!this._preferences || !this._info) {
      return;
    }
    const statIDs = getReferencedStatisticIds(this._preferences, this._info);
    const statsMetadataArray = await getStatisticMetadata(
      this._api.callWS,
      statIDs
    );
    const statsMetadata: Record<string, StatisticsMetaData> = {};
    statsMetadataArray.forEach((x) => {
      statsMetadata[x.statistic_id] = x;
    });
    this._statsMetadata = statsMetadata;
  }

  private _dismissedSuggestionsChanged(
    ev: HASSDomEvent<HASSDomEvents["energy-suggestions-dismissed-count"]>
  ) {
    this._dismissedSuggestions = ev.detail.count;
    if (!this._dismissedSuggestions) {
      this._showDismissedSuggestions = false;
    }
  }

  private _toggleDismissedSuggestions() {
    this._showDismissedSuggestions = !this._showDismissedSuggestions;
  }

  private _customise() {
    if (!this._preferences) {
      return;
    }
    showEnergyCustomiseDialog(this, {
      preferences: this._preferences,
      saveCallback: () => {
        showToast(this, {
          message: this._i18n.localize(
            "ui.panel.config.energy.customise.saved"
          ),
        });
      },
    });
  }

  private async _downloadDiagnostics() {
    const data = {
      version: this._hassConfig.config.version,
      info: this._info,
      preferences: this._preferences,
      metadata: this._statsMetadata,
      entities: Object.fromEntries(
        Object.keys(this._statsMetadata || {}).map((key) => [
          key,
          this._entities[key],
        ])
      ),
      states: Object.fromEntries(
        Object.keys(this._statsMetadata || {}).map((key) => [
          key,
          this._states[key],
        ])
      ),
      issues: this._validationResult,
    };
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    fileDownload(url, "energy_diagnostics.json");
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .toolbar-icons {
          display: flex;
          align-items: center;
        }
        .content {
          padding: 0 var(--ha-content-gutter);
          max-width: var(--ha-content-width-narrow);
          margin: 0 auto;
        }

        ha-alert {
          display: block;
          margin: 12px auto;
        }

        ha-energy-suggestions,
        ha-energy-grid-settings,
        ha-energy-solar-settings,
        ha-energy-home-settings,
        ha-energy-battery-settings,
        ha-energy-gas-settings,
        ha-energy-heat-settings,
        ha-energy-water-settings,
        ha-energy-device-settings,
        ha-energy-device-settings-water-gas-heat,
        ha-energy-fixed-cost-settings {
          display: block;
          margin-bottom: 12px;
        }

        .editor-page {
          height: 100%;
          max-width: none;
          margin: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-energy": HaConfigEnergy;
  }
}
