import "../../../layouts/hass-error-screen";
import {
  mdiDotsVertical,
  mdiDownload,
  mdiEye,
  mdiEyeOff,
  mdiFire,
  mdiLightningBolt,
  mdiPencil,
  mdiThermometer,
  mdiViewDashboardEdit,
  mdiWater,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { cache } from "lit/directives/cache";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { navigate } from "../../../common/navigate";
import type {
  EnergyPreferencesValidation,
  EnergyInfo,
  EnergyPreferences,
  TemperatureOverlayType,
  TemperatureSensorPreference,
} from "../../../data/energy";
import {
  getEnergyPreferenceValidation,
  getEnergyInfo,
  getEnergyPreferences,
  getReferencedStatisticIds,
  getTemperatureSensors,
  saveEnergyPreferences,
} from "../../../data/energy";
import type { StatisticsMetaData } from "../../../data/recorder";
import {
  getStatisticMetadata,
  StatisticMeanType,
} from "../../../data/recorder";
import { showFormDialog } from "../../../dialogs/form/show-form-dialog";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-tabs-subpage";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant, Route } from "../../../types";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "./components/ha-energy-device-settings";
import "./components/ha-energy-device-settings-water-gas";
import "./components/ha-energy-grid-settings";
import "./components/ha-energy-solar-settings";
import "./components/ha-energy-home-settings";
import "./components/ha-energy-battery-settings";
import "./components/ha-energy-gas-settings";
import "./components/ha-energy-water-settings";
import "./components/ha-energy-suggestions";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import { fileDownload } from "../../../util/file_download";
import { showToast } from "../../../util/toast";
import type { PageNavigation } from "../../../layouts/hass-tabs-subpage";
import { showEnergyCustomiseDialog } from "./dialogs/show-dialog-energy-customise";
import { energyCardStyles } from "./components/styles";

const INITIAL_CONFIG: EnergyPreferences = {
  energy_sources: [],
  device_consumption: [],
  device_consumption_water: [],
  device_consumption_gas: [],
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
];

// Editor pages are at <tab>/<kind>/<key>, with `new` as the key of a new item
const EDITOR_KINDS: Record<string, string[]> = {
  electricity: ["grid", "solar", "home", "battery", "device"],
  gas: ["gas", "device"],
  water: ["water", "device"],
};

@customElement("ha-config-energy")
class HaConfigEnergy extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _info?: EnergyInfo;

  @state() private _preferences?: EnergyPreferences;

  @state() private _validationResult?: EnergyPreferencesValidation;

  @state() private _error?: string;

  @state() private _statsMetadata?: Record<string, StatisticsMetaData>;

  // Dismissed meters on the current tab, as counted by the suggestions card
  @state() private _dismissedSuggestions = 0;

  @state() private _showDismissedSuggestions = false;

  private _temperatureSaveQueue: Promise<void> = Promise.resolve();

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
        .hass=${this.hass}
        .narrow=${this.narrow}
      ></hass-loading-screen>`;
    }

    if (this._error) {
      return html`<hass-error-screen
        .hass=${this.hass}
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
            .hass=${this.hass}
            .narrow=${this.narrow}
          ></hass-loading-screen>`;
    }

    return html`
      <hass-tabs-subpage
        .hass=${this.hass}
        back-path="/config/lovelace/dashboards"
        .route=${this.route}
        .tabs=${TABS}
      >
        <div slot="toolbar-icon" class="toolbar-icons">
          <ha-icon-button
            .path=${mdiViewDashboardEdit}
            .label=${this.hass.localize(
              "ui.panel.config.energy.customise.toolbar_action"
            )}
            @click=${this._customise}
          ></ha-icon-button>
          <ha-icon-button
            .path=${mdiDownload}
            .label=${this.hass.localize(
              "ui.panel.config.devices.download_diagnostics"
            )}
            @click=${this._downloadDiagnostics}
          ></ha-icon-button>
          ${
            this._dismissedSuggestions
              ? html`<ha-dropdown
                  @wa-select=${this._toggleDismissedSuggestions}
                >
                  <ha-icon-button
                    slot="trigger"
                    .label=${this.hass.localize("ui.common.menu")}
                    .path=${mdiDotsVertical}
                  ></ha-icon-button>
                  <ha-dropdown-item value="toggle_dismissed">
                    <ha-svg-icon
                      slot="icon"
                      .path=${this._showDismissedSuggestions ? mdiEyeOff : mdiEye}
                    ></ha-svg-icon>
                    ${
                      this._showDismissedSuggestions
                        ? this.hass.localize(
                            "ui.panel.config.energy.suggestions.hide_dismissed"
                          )
                        : this.hass.localize(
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
          ${this.hass.localize("ui.panel.config.energy.new_device_info")}
        </ha-alert>
        <div class="content">
          <ha-energy-suggestions
            .preferences=${this._preferences!}
            .listPath=${`${this.route.prefix}/${this._currTab}`}
            .tab=${this._currTab}
            .showDismissed=${this._showDismissedSuggestions}
            @energy-suggestions-dismissed-count=${this._dismissedSuggestionsChanged}
          ></ha-energy-suggestions>
          ${cache(this._renderTabContent())}
          ${
            this._currTab === "electricity" || this._currTab === "gas"
              ? this._renderTemperatureSettings()
              : nothing
          }
        </div>
      </hass-tabs-subpage>
    `;
  }

  private _renderTemperatureSettings(): TemplateResult {
    const type = this._temperatureType;
    const sensors = getTemperatureSensors(this._preferences!, type);
    return html`
      <ha-card class="temperature-settings">
        <h1 class="card-header">
          <ha-svg-icon .path=${mdiThermometer}></ha-svg-icon>
          ${this.hass.localize("ui.panel.config.energy.temperature_overlays.title")}
        </h1>
        <div class="card-content">
          <p>
            ${this.hass.localize(
              `ui.panel.config.energy.temperature_overlays.description_${type}`
            )}
          </p>
          ${
            sensors.length
              ? html`<ul>
                  ${sensors.map((sensor) => {
                    const entity = this.hass.states[sensor.entity_id];
                    const defaultName = entity
                      ? this.hass.formatEntityName(entity)
                      : sensor.entity_id;
                    return html`<li>
                      <span>
                        ${sensor.name || defaultName}
                        ${sensor.name ? html`<small>${defaultName}</small>` : nothing}
                      </span>
                      <ha-icon-button
                        .path=${mdiPencil}
                        data-entity-id=${sensor.entity_id}
                        .label=${this.hass.localize(
                          "ui.panel.config.energy.temperature_overlays.edit_name",
                          { sensor: sensor.name || defaultName }
                        )}
                        @click=${this._editTemperatureName}
                      ></ha-icon-button>
                    </li>`;
                  })}
                </ul>`
              : nothing
          }
          <ha-button @click=${this._configureTemperatures}>
            ${this.hass.localize("ui.common.edit")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private get _temperatureType(): TemperatureOverlayType {
    return this._currTab === "gas" ? "gas" : "electricity";
  }

  private _configureTemperatures = async () => {
    const type = this._temperatureType;
    const result = await showFormDialog(this, {
      title: this.hass.localize(
        "ui.panel.config.energy.temperature_overlays.title"
      ),
      schema: [
        {
          name: "temperature_sensors",
          selector: {
            entity: {
              multiple: true,
              filter: { domain: "sensor", device_class: "temperature" },
            },
          },
        },
      ],
      data: {
        temperature_sensors: getTemperatureSensors(
          this._preferences!,
          type
        ).map((sensor) => sensor.entity_id),
      },
      computeLabel: () =>
        this.hass.localize(
          "ui.panel.config.energy.temperature_overlays.sensors"
        ),
      computeHelper: () =>
        this.hass.localize("ui.panel.config.energy.temperature_overlays.help"),
    });
    if (!result) {
      return;
    }

    try {
      const sensors: string[] = result.temperature_sensors ?? [];
      const metadata = sensors.length
        ? await getStatisticMetadata(this.hass.callWS, sensors)
        : [];
      const invalid = sensors.filter(
        (id) =>
          !metadata.some(
            (stat) =>
              stat.statistic_id === id &&
              stat.mean_type === StatisticMeanType.ARITHMETIC &&
              ["°C", "°F", "K"].includes(
                stat.statistics_unit_of_measurement ?? ""
              )
          )
      );
      if (invalid.length) {
        showAlertDialog(this, {
          title: this.hass.localize(
            "ui.panel.config.energy.temperature_overlays.title"
          ),
          text: this.hass.localize(
            "ui.panel.config.energy.temperature_overlays.missing_statistics",
            { sensors: invalid.join(", ") }
          ),
        });
        return;
      }
      await this._saveTemperatureSensors(type, (current) =>
        sensors.map(
          (entity_id) =>
            current.find((sensor) => sensor.entity_id === entity_id) ?? {
              entity_id,
            }
        )
      );
    } catch (err) {
      showAlertDialog(this, {
        title: this.hass.localize(
          "ui.panel.config.energy.temperature_overlays.title"
        ),
        text: (err as Error).message,
      });
    }
  };

  private _editTemperatureName = async (ev: MouseEvent) => {
    const type = this._temperatureType;
    const entityId = (ev.currentTarget as HTMLElement).dataset.entityId;
    const sensor = getTemperatureSensors(this._preferences!, type).find(
      (item) => item.entity_id === entityId
    )!;
    const entity = this.hass.states[sensor.entity_id];
    const defaultName = entity
      ? this.hass.formatEntityName(entity)
      : sensor.entity_id;
    const result = await showFormDialog(this, {
      title: this.hass.localize(
        "ui.panel.config.energy.temperature_overlays.edit_name",
        { sensor: defaultName }
      ),
      schema: [
        { name: "name", selector: { text: { placeholder: defaultName } } },
      ],
      data: { name: sensor.name ?? "" },
      computeLabel: () =>
        this.hass.localize(
          "ui.panel.config.energy.temperature_overlays.display_name"
        ),
      computeHelper: () =>
        this.hass.localize(
          "ui.panel.config.energy.temperature_overlays.display_name_help"
        ),
    });
    if (!result) {
      return;
    }
    const name = (result.name as string | undefined)?.trim();
    try {
      await this._saveTemperatureSensors(type, (sensors) =>
        sensors.map((item) =>
          item.entity_id === sensor.entity_id
            ? { entity_id: item.entity_id, ...(name ? { name } : {}) }
            : item
        )
      );
    } catch (err) {
      showAlertDialog(this, {
        title: this.hass.localize(
          "ui.panel.config.energy.temperature_overlays.title"
        ),
        text: (err as Error).message,
      });
    }
  };

  private async _saveTemperatureSensors(
    type: TemperatureOverlayType,
    updateSensors: (
      sensors: TemperatureSensorPreference[]
    ) => TemperatureSensorPreference[]
  ) {
    const save = this._temperatureSaveQueue.then(async () => {
      const sensors = updateSensors(
        getTemperatureSensors(this._preferences!, type)
      );
      this._preferences = await saveEnergyPreferences(this.hass, {
        [`temperature_sensors_${type}`]: sensors,
      });
    });
    this._temperatureSaveQueue = save.catch(() => undefined);
    await save;
  }

  private _renderTabContent(): TemplateResult | typeof nothing {
    const listPath = `${this.route.prefix}/${this._currTab}`;
    switch (this._currTab) {
      case "electricity":
        return html`
          <ha-energy-grid-settings
            .hass=${this.hass}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-grid-settings>
          <ha-energy-solar-settings
            .hass=${this.hass}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            .info=${this._info}
            @value-changed=${this._prefsChanged}
          ></ha-energy-solar-settings>
          <ha-energy-home-settings
            .hass=${this.hass}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-home-settings>
          <ha-energy-battery-settings
            .hass=${this.hass}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-battery-settings>
          <ha-energy-device-settings
            .hass=${this.hass}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings>
        `;
      case "gas":
        return html`
          <ha-energy-gas-settings
            .hass=${this.hass}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-gas-settings>
          <ha-energy-device-settings-water-gas
            .hass=${this.hass}
            .resource=${"gas"}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings-water-gas>
        `;
      case "water":
        return html`
          <ha-energy-water-settings
            .hass=${this.hass}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-water-settings>
          <ha-energy-device-settings-water-gas
            .hass=${this.hass}
            .resource=${"water"}
            .preferences=${this._preferences!}
            .listPath=${listPath}
            .statsMetadata=${this._statsMetadata}
            .validationResult=${this._validationResult}
            @value-changed=${this._prefsChanged}
          ></ha-energy-device-settings-water-gas>
        `;
      default:
        return nothing;
    }
  }

  private _renderEditorPage(kind: string, key: string) {
    const listPath = `${this.route.prefix}/${this._currTab}`;
    switch (`${this._currTab}/${kind}`) {
      case "electricity/grid":
        return html`<ha-energy-grid-settings
          class="editor-page"
          .hass=${this.hass}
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
          .hass=${this.hass}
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
          .hass=${this.hass}
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-home-settings>`;
      case "electricity/battery":
        return html`<ha-energy-battery-settings
          class="editor-page"
          .hass=${this.hass}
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
          .hass=${this.hass}
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-device-settings>`;
      case "gas/gas":
        return html`<ha-energy-gas-settings
          class="editor-page"
          .hass=${this.hass}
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
          .hass=${this.hass}
          .narrow=${this.narrow}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-water-settings>`;
      case "gas/device":
        return html`<ha-energy-device-settings-water-gas
          class="editor-page"
          .hass=${this.hass}
          .narrow=${this.narrow}
          .resource=${"gas"}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-device-settings-water-gas>`;
      case "water/device":
        return html`<ha-energy-device-settings-water-gas
          class="editor-page"
          .hass=${this.hass}
          .narrow=${this.narrow}
          .resource=${"water"}
          .preferences=${this._preferences!}
          .statsMetadata=${this._statsMetadata}
          .listPath=${listPath}
          .editKey=${key}
          @value-changed=${this._prefsChanged}
        ></ha-energy-device-settings-water-gas>`;
      default:
        return nothing;
    }
  }

  private async _fetchConfig() {
    this._error = undefined;

    const validationPromise = getEnergyPreferenceValidation(this.hass);
    const energyInfoPromise = await getEnergyInfo(this.hass.callWS);
    try {
      this._preferences = await getEnergyPreferences(this.hass.callWS);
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
      this._validationResult = await getEnergyPreferenceValidation(this.hass);
    } catch (err: any) {
      this._error = err.message;
    }
    this._info = await getEnergyInfo(this.hass.callWS);
    await this._fetchMetaData();
  }

  private async _fetchMetaData() {
    if (!this._preferences || !this._info) {
      return;
    }
    const statIDs = getReferencedStatisticIds(this._preferences, this._info);
    const statsMetadataArray = await getStatisticMetadata(
      this.hass.callWS,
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
          message: this.hass.localize("ui.panel.config.energy.customise.saved"),
        });
      },
    });
  }

  private async _downloadDiagnostics() {
    const data = {
      version: this.hass.config.version,
      info: this._info,
      preferences: this._preferences,
      metadata: this._statsMetadata,
      entities: Object.fromEntries(
        Object.keys(this._statsMetadata || {}).map((key) => [
          key,
          this.hass.entities[key],
        ])
      ),
      states: Object.fromEntries(
        Object.keys(this._statsMetadata || {}).map((key) => [
          key,
          this.hass.states[key],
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
      energyCardStyles,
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
        .temperature-settings li {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .temperature-settings small {
          display: block;
          color: var(--secondary-text-color);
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
        ha-energy-water-settings,
        ha-energy-device-settings,
        ha-energy-device-settings-water-gas {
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
