import { mdiDelete, mdiPlus } from "@mdi/js";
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
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import "../../../../components/automation/ha-automation-row";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import type {
  EnergyPreferences,
  EnergyPreferencesValidation,
  EnergyValidationIssue,
  MeteredResourceType,
  MeterSourceTypeEnergyPreference,
} from "../../../../data/energy";
import {
  getResourceUnitClass,
  saveEnergyPreferences,
} from "../../../../data/energy";
import {
  ENERGY_RESOURCE_MAP,
  getResourceSources,
} from "../../../../data/energy-resources";
import type { StatisticsMetaData } from "../../../../data/recorder";
import { getStatisticLabel } from "../../../../data/recorder";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import {
  apiContext,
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
import { documentationUrlForVersion } from "../../../../util/documentation-url";
import { showEnergySettingsDialog } from "../dialogs/show-dialogs-energy";
import type { EnergyEditorConfig } from "../editors/energy-editor";
import "../ha-energy-editor-page";
import type { EnergyEditorPageConfig } from "../ha-energy-editor-page";
import "./ha-energy-validation-result";
import { energyCardStyles } from "./styles";

@customElement("ha-energy-resource-settings")
export class EnergyResourceSettings extends LitElement {
  @property({ attribute: false }) public resource!: MeteredResourceType;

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

  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  protected render(): TemplateResult {
    if (this.listPath && this.editKey !== undefined) {
      return html`<ha-energy-editor-page
        .narrow=${this.narrow}
        .backPath=${this.listPath}
        .config=${this._editorPage(this.editKey, this.resource)}
      ></ha-energy-editor-page>`;
    }

    const definition = ENERGY_RESOURCE_MAP[this.resource];
    const sources: MeterSourceTypeEnergyPreference[] = [];
    const validation: EnergyValidationIssue[][] = [];

    this.preferences.sources.forEach((source, idx) => {
      if (source.resource !== this.resource) {
        return;
      }
      sources.push(source as MeterSourceTypeEnergyPreference);

      if (this.validationResult) {
        validation.push(this.validationResult.sources[idx]);
      }
    });

    return html`
      <ha-card>
        <h1 class="card-header">
          <ha-svg-icon .path=${definition.icon}></ha-svg-icon>
          ${this._t("title")}
        </h1>

        <div class="card-content">
          <p>
            ${this._t("sub")}
            <a
              target="_blank"
              rel="noopener noreferrer"
              href=${documentationUrlForVersion(
                this._haVersion ?? "",
                definition.docsPath
              )}
              >${this._t("learn_more")}</a
            >
          </p>
          ${validation.map(
            (result) => html`
              <ha-energy-validation-result
                .issues=${result}
              ></ha-energy-validation-result>
            `
          )}
          ${
            sources.length > 0
              ? html`
                  <div class="items">
                    ${sources.map((source) => {
                      const entityState = this._states[source.stat_energy_from];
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
                                    .path=${definition.icon}
                                  ></ha-svg-icon>`
                            }
                            <div slot="header" class="row-header">
                              <span class="label"
                                >${this._sourceName(source)}</span
                              >
                            </div>
                            <ha-icon-button
                              slot="icons"
                              .label=${this._t(
                                `delete_${this.resource}_source`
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
            <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
            ${this._t(`add_${this.resource}_source`)}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _t(key: string): string {
    return this._localize(
      `ui.panel.config.energy.${this.resource}.${key}` as LocalizeKeys
    );
  }

  private _sourceName(source: MeterSourceTypeEnergyPreference) {
    return (
      source.name ||
      getStatisticLabel(
        this._states,
        this._formatEntityName,
        source.stat_energy_from,
        this.statsMetadata?.[source.stat_energy_from]
      )
    );
  }

  private _addSource() {
    this._openEditor();
  }

  private _editSource(ev) {
    this._openEditor(ev.currentTarget.source);
  }

  private _openEditor(source?: MeterSourceTypeEnergyPreference) {
    showEnergySettingsDialog(this, {
      editor: this._editorConfig(this.preferences, source),
    });
  }

  private _editorHref(source?: MeterSourceTypeEnergyPreference) {
    return this.listPath
      ? `${this.listPath}/${this.resource}/${source ? encodeURIComponent(source.stat_energy_from) : "new"}`
      : undefined;
  }

  private _editorConfig(
    preferences: EnergyPreferences,
    source?: MeterSourceTypeEnergyPreference
  ): EnergyEditorConfig {
    return {
      kind: "resource",
      params: {
        resource: this.resource,
        source: source ? { ...source } : undefined,
        statsMetadata: this.statsMetadata,
        allowedUnitClass: getResourceUnitClass(
          this.resource,
          preferences,
          this.statsMetadata,
          { statId: source?.stat_energy_from, from: "source" }
        ),
        sources: getResourceSources(preferences, this.resource),
        saveCallback: (newSource) => this._saveSource(newSource, source),
      },
    };
  }

  private _sourceIndex(source: MeterSourceTypeEnergyPreference) {
    const sources = this.preferences.sources;
    const index = sources.indexOf(source);
    if (index !== -1) {
      return index;
    }
    // Saving replaces the preferences, after which only the statistic matches
    return sources.findIndex(
      (src) =>
        src.resource === this.resource &&
        src.stat_energy_from === source.stat_energy_from
    );
  }

  // Kept per item: a save replaces the preferences right before the page leaves
  private _editorPage = memoizeOne(
    (
      key: string,
      resource: MeteredResourceType
    ): EnergyEditorPageConfig | undefined => {
      if (key === "new") {
        return this._pageConfig(this._editorConfig(this.preferences));
      }
      const source = getResourceSources(this.preferences, resource).find(
        (src) => src.stat_energy_from === key
      );
      return (
        source &&
        this._pageConfig(this._editorConfig(this.preferences, source), source)
      );
    }
  );

  private _pageConfig(
    editor: EnergyEditorConfig,
    source?: MeterSourceTypeEnergyPreference
  ): EnergyEditorPageConfig {
    if (!source) {
      return {
        editor,
        title: this._t(`add_${this.resource}_source`),
      };
    }
    return {
      editor,
      title: this._sourceName(source),
      delete: {
        label: this._t(`delete_${this.resource}_source`),
        action: () => this._deleteSource(source),
      },
    };
  }

  private async _saveSource(
    source: MeterSourceTypeEnergyPreference,
    original?: MeterSourceTypeEnergyPreference
  ) {
    const sources = [...this.preferences.sources];
    const index = original ? this._sourceIndex(original) : -1;
    if (index === -1) {
      delete source.unit_of_measurement;
      sources.push(source);
    } else {
      sources[index] = source;
    }
    await this._savePreferences({
      ...this.preferences,
      sources: sources,
    });
  }

  private _deleteSourceClicked(ev) {
    ev.stopPropagation();
    this._deleteSource(ev.currentTarget.source);
  }

  private async _deleteSource(
    source: MeterSourceTypeEnergyPreference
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
        sources: this.preferences.sources.filter((_src, idx) => idx !== index),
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
    "ha-energy-resource-settings": EnergyResourceSettings;
  }
}
