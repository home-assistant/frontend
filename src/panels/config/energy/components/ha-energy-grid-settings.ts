import { mdiDelete, mdiPlus, mdiTransmissionTower } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { html, LitElement, nothing } from "lit";
import memoizeOne from "memoize-one";
import { customElement, property, state } from "lit/decorators";
import type { ContextType } from "@lit/context";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import { stopPropagation } from "../../../../common/dom/stop_propagation";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/automation/ha-automation-row";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import type { ConfigEntry } from "../../../../data/config_entries";
import {
  deleteConfigEntry,
  getConfigEntries,
} from "../../../../data/config_entries";
import type {
  EnergyPreferences,
  EnergyPreferencesValidation,
  EnergyValidationIssue,
  GridSourceTypeEnergyPreference,
} from "../../../../data/energy";
import { saveEnergyPreferences } from "../../../../data/energy";
import type { StatisticsMetaData } from "../../../../data/recorder";
import { getStatisticLabel } from "../../../../data/recorder";
import { showConfigFlowDialog } from "../../../../dialogs/config-flow/show-dialog-config-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  formattersContext,
  statesContext,
  uiContext,
} from "../../../../data/context";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../../types";
import { brandsUrl } from "../../../../util/brands-url";
import { documentationUrlForVersion } from "../../../../util/documentation-url";
import { showEnergySettingsDialog } from "../dialogs/show-dialogs-energy";
import type { EnergyEditorConfig } from "../editors/energy-editor";
import "../ha-energy-editor-page";
import type { EnergyEditorPageConfig } from "../ha-energy-editor-page";
import "./ha-energy-validation-result";
import { energyCardStyles } from "./styles";

const isGridSource = (
  source: EnergyPreferences["energy_sources"][number]
): source is GridSourceTypeEnergyPreference => source.type === "grid";

// At least one of import/export/power must exist (enforced by validation)
const primaryStat = (source: GridSourceTypeEnergyPreference) =>
  (source.stat_energy_from || source.stat_energy_to || source.stat_rate)!;

@customElement("ha-energy-grid-settings")
export class EnergyGridSettings extends LitElement {
  @property({ attribute: false })
  public preferences!: EnergyPreferences;

  @property({ attribute: false })
  public statsMetadata?: Record<string, StatisticsMetaData>;

  @property({ attribute: false })
  public validationResult?: EnergyPreferencesValidation;

  /** Path of the list page, editors open on pages under it instead of dialogs */
  @property({ attribute: false }) public listPath?: string;

  /** Shows the editor page of the item with this key, or `new` to add one */
  @property({ attribute: false }) public editKey?: string;

  @property({ type: Boolean }) public narrow = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state() private _co2ConfigEntry?: ConfigEntry;

  protected firstUpdated() {
    this._fetchCO2SignalConfigEntries();
  }

  protected render(): TemplateResult {
    if (this.listPath && this.editKey !== undefined) {
      return html`<ha-energy-editor-page
        .narrow=${this.narrow}
        .backPath=${this.listPath}
        .config=${this._editorPage(this.editKey)}
      ></ha-energy-editor-page>`;
    }

    const gridSources: GridSourceTypeEnergyPreference[] = [];
    const gridValidation: EnergyValidationIssue[][] = [];

    this.preferences.energy_sources.forEach((source, idx) => {
      if (!isGridSource(source)) {
        return;
      }
      gridSources.push(source);

      if (this.validationResult) {
        gridValidation.push(this.validationResult.energy_sources[idx]);
      }
    });

    return html`
      <ha-card>
        <h1 class="card-header">
          <ha-svg-icon .path=${mdiTransmissionTower}></ha-svg-icon>
          ${this._localize("ui.panel.config.energy.grid.title")}
        </h1>

        <div class="card-content">
          <p>
            ${this._localize("ui.panel.config.energy.grid.sub")}
            <a
              target="_blank"
              rel="noopener noreferrer"
              href=${documentationUrlForVersion(
                this._haVersion ?? "",
                "/docs/energy/electricity-grid/"
              )}
              >${this._localize("ui.panel.config.energy.grid.learn_more")}</a
            >
          </p>
          ${gridValidation.map(
            (result) => html`
              <ha-energy-validation-result
                .issues=${result}
              ></ha-energy-validation-result>
            `
          )}

          <h3>
            ${this._localize("ui.panel.config.energy.grid.grid_connections")}
          </h3>
          ${
            gridSources.length > 0
              ? html`
                  <div class="items">
                    ${gridSources.map((source) => {
                      const stat = primaryStat(source);
                      const entityState = this._states[stat];
                      return html`
                        <ha-card outlined>
                          <ha-automation-row
                            .source=${source}
                            .href=${this._editorHref(source)}
                            @click=${this.listPath ? nothing : this._editSource}
                          >
                            ${
                              entityState?.attributes.icon
                                ? html`<ha-icon
                                    slot="leading-icon"
                                    .icon=${entityState.attributes.icon}
                                  ></ha-icon>`
                                : html`<ha-svg-icon
                                    slot="leading-icon"
                                    .path=${mdiTransmissionTower}
                                  ></ha-svg-icon>`
                            }
                            <div slot="header" class="row-header">
                              <span class="label"
                                >${this._sourceName(source)}</span
                              >
                              ${
                                source.stat_energy_from &&
                                source.stat_energy_to &&
                                !source.name
                                  ? html`<span class="label secondary"
                                      >${getStatisticLabel(
                                        this._states,
                                        this._formatEntityName,
                                        source.stat_energy_to,
                                        this.statsMetadata?.[
                                          source.stat_energy_to
                                        ]
                                      )}</span
                                    >`
                                  : nothing
                              }
                            </div>
                            <ha-icon-button
                              slot="icons"
                              .label=${this._localize(
                                "ui.panel.config.energy.grid.delete_connection"
                              )}
                              .path=${mdiDelete}
                              .source=${source}
                              @click=${this._deleteSourceClicked}
                              @keydown=${stopPropagation}
                            ></ha-icon-button>
                          </ha-automation-row>
                        </ha-card>
                      `;
                    })}
                  </div>
                `
              : nothing
          }
          <ha-button
            .href=${this._editorHref()}
            @click=${this.listPath ? nothing : this._addSource}
            appearance="filled"
            size="s"
          >
            <ha-svg-icon .path=${mdiPlus} slot="start"></ha-svg-icon>
            ${this._localize("ui.panel.config.energy.grid.add_connection")}
          </ha-button>

          <h3>
            ${this._localize(
              "ui.panel.config.energy.grid.grid_carbon_footprint"
            )}
          </h3>
          ${
            this._co2ConfigEntry
              ? html`
                  <div class="items">
                    <ha-card outlined>
                      <ha-automation-row
                        .href=${`/config/integrations/integration/${this._co2ConfigEntry.domain}`}
                      >
                        <img
                          slot="leading-icon"
                          alt=""
                          crossorigin="anonymous"
                          referrerpolicy="no-referrer"
                          src=${brandsUrl(
                            {
                              domain: "co2signal",
                              type: "icon",
                              darkOptimized: this._ui.themes?.darkMode,
                            },
                            this._connection.hassUrl()
                          )}
                        />
                        <div slot="header" class="row-header">
                          <span class="label"
                            >${this._co2ConfigEntry.title}</span
                          >
                        </div>
                        <ha-icon-button
                          slot="icons"
                          .label=${this._localize(
                            "ui.panel.config.energy.grid.remove_co2_signal"
                          )}
                          .path=${mdiDelete}
                          @click=${this._removeCO2Sensor}
                          @keydown=${stopPropagation}
                        ></ha-icon-button>
                      </ha-automation-row>
                    </ha-card>
                  </div>
                `
              : html`
                  <ha-button
                    @click=${this._addCO2Sensor}
                    appearance="filled"
                    size="s"
                  >
                    <ha-svg-icon .path=${mdiPlus} slot="start"></ha-svg-icon>
                    ${this._localize(
                      "ui.panel.config.energy.grid.add_co2_signal"
                    )}
                  </ha-button>
                `
          }
        </div>
      </ha-card>
    `;
  }

  private _sourceName(source: GridSourceTypeEnergyPreference) {
    const stat = primaryStat(source);
    return (
      source.name ||
      getStatisticLabel(
        this._states,
        this._formatEntityName,
        stat,
        this.statsMetadata?.[stat]
      )
    );
  }

  private async _fetchCO2SignalConfigEntries() {
    const entries = await getConfigEntries(this._api, { domain: "co2signal" });
    this._co2ConfigEntry = entries.length ? entries[0] : undefined;
  }

  private _addCO2Sensor() {
    showConfigFlowDialog(this, {
      startFlowHandler: "co2signal",
      dialogClosedCallback: () => {
        this._fetchCO2SignalConfigEntries();
      },
    });
  }

  private async _removeCO2Sensor(ev: Event) {
    ev.stopPropagation();
    if (
      !(await showConfirmationDialog(this, {
        title: this._localize("ui.panel.config.energy.delete_integration"),
      }))
    ) {
      return;
    }

    await deleteConfigEntry(this._api, this._co2ConfigEntry!.entry_id);
    this._fetchCO2SignalConfigEntries();
  }

  private _addSource() {
    this._openEditor();
  }

  private _editSource(ev) {
    this._openEditor(ev.currentTarget.source);
  }

  private _openEditor(source?: GridSourceTypeEnergyPreference) {
    showEnergySettingsDialog(this, {
      editor: this._editorConfig(this.preferences, source),
    });
  }

  private _editorHref(source?: GridSourceTypeEnergyPreference) {
    return this.listPath
      ? `${this.listPath}/grid/${source ? encodeURIComponent(primaryStat(source)) : "new"}`
      : undefined;
  }

  private _editorConfig(
    preferences: EnergyPreferences,
    source?: GridSourceTypeEnergyPreference
  ): EnergyEditorConfig {
    return {
      kind: "grid",
      params: {
        statsMetadata: this.statsMetadata,
        source: source ? { ...source } : undefined,
        grid_sources: preferences.energy_sources.filter(isGridSource),
        saveCallback: (newSource) => this._saveSource(newSource, source),
      },
    };
  }

  private _sourceIndex(source: GridSourceTypeEnergyPreference) {
    const sources = this.preferences.energy_sources;
    const index = sources.indexOf(source);
    if (index !== -1) {
      return index;
    }
    // Saving replaces the preferences, after which only the statistic matches
    const stat = primaryStat(source);
    return sources.findIndex(
      (src) => isGridSource(src) && primaryStat(src) === stat
    );
  }

  // Kept per item: a save replaces the preferences right before the page leaves
  private _editorPage = memoizeOne(
    (key: string): EnergyEditorPageConfig | undefined => {
      if (key === "new") {
        return this._pageConfig(this._editorConfig(this.preferences));
      }
      const source = this.preferences.energy_sources.find(
        (src): src is GridSourceTypeEnergyPreference =>
          isGridSource(src) && primaryStat(src) === key
      );
      return (
        source &&
        this._pageConfig(this._editorConfig(this.preferences, source), source)
      );
    }
  );

  private _pageConfig(
    editor: EnergyEditorConfig,
    source?: GridSourceTypeEnergyPreference
  ): EnergyEditorPageConfig {
    if (!source) {
      return {
        editor,
        title: this._localize("ui.panel.config.energy.grid.add_connection"),
      };
    }
    return {
      editor,
      title: this._sourceName(source),
      delete: {
        label: this._localize("ui.panel.config.energy.grid.delete_connection"),
        action: () => this._deleteSource(source),
      },
    };
  }

  private async _saveSource(
    source: GridSourceTypeEnergyPreference,
    original?: GridSourceTypeEnergyPreference
  ) {
    const sources = [...this.preferences.energy_sources];
    const index = original ? this._sourceIndex(original) : -1;
    if (index === -1) {
      sources.push(source);
    } else {
      sources[index] = source;
    }
    await this._savePreferences({
      ...this.preferences,
      energy_sources: sources,
    });
  }

  private _deleteSourceClicked(ev) {
    ev.stopPropagation();
    this._deleteSource(ev.currentTarget.source);
  }

  private async _deleteSource(
    source: GridSourceTypeEnergyPreference
  ): Promise<boolean> {
    if (
      !(await showConfirmationDialog(this, {
        title: this._localize("ui.panel.config.energy.delete_source"),
      }))
    ) {
      return false;
    }

    const index = this._sourceIndex(source);
    if (index === -1) {
      return false;
    }
    try {
      await this._savePreferences({
        ...this.preferences,
        energy_sources: this.preferences.energy_sources.filter(
          (_src, idx) => idx !== index
        ),
      });
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._localize("ui.panel.config.energy.save_config_failed", {
          error: err.message,
        }),
      });
      return false;
    }
    return true;
  }

  private async _savePreferences(preferences: EnergyPreferences) {
    const result = await saveEnergyPreferences(
      this._api.callWS,
      this._connection.connection,
      this._ui.panelUrl,
      preferences
    );
    fireEvent(this, "value-changed", { value: result });
    return result;
  }

  static get styles(): CSSResultGroup {
    return [haStyle, energyCardStyles];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-energy-grid-settings": EnergyGridSettings;
  }
}
