import { mdiPlus } from "@mdi/js";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import type { ContextType } from "@lit/context";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-button";
import "../../../../components/ha-svg-icon";
import { formattersContext, statesContext } from "../../../../data/context";
import type { LovelaceConfig } from "../../../../data/lovelace/config/types";
import { showSaveSuccessToast } from "../../../../util/toast-saved-success";
import { computeUnusedEntities } from "../../common/compute-unused-entities";
import {
  computeCards,
  computeSection,
} from "../../common/generate-lovelace-config";
import type { Lovelace } from "../../types";
import "../card-editor/hui-entity-picker-table";
import { showSuggestCardDialog } from "../card-editor/show-suggest-card-dialog";
import { showSelectViewDialog } from "../select-view/show-select-view-dialog";

@customElement("hui-unused-entities")
export class HuiUnusedEntities extends LitElement {
  @property({ attribute: false }) public lovelace!: Lovelace;

  @property({ type: Boolean }) public narrow = false;

  @state() private _unusedEntities: string[] = [];

  @state() private _selectedEntities: string[] = [];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: ContextType<typeof formattersContext>;

  private get _config(): LovelaceConfig {
    return this.lovelace.config;
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);

    if (changedProperties.has("lovelace")) {
      this._getUnusedEntities();
    }
  }

  protected render() {
    if (!this.lovelace) {
      return nothing;
    }

    if (this.lovelace.mode === "storage" && this.lovelace.editMode === false) {
      return nothing;
    }

    return html`
      <div class="container">
        ${
          !this.narrow
            ? html`
                <ha-card
                  header=${this._localize(
                    "ui.panel.lovelace.unused_entities.title"
                  )}
                >
                  <div class="card-content">
                    ${this._localize(
                      "ui.panel.lovelace.unused_entities.available_entities"
                    )}
                    ${
                      this.lovelace.mode === "storage"
                        ? html`
                            <br />${this._localize(
                              "ui.panel.lovelace.unused_entities.select_to_add"
                            )}
                          `
                        : ""
                    }
                  </div>
                </ha-card>
              `
            : ""
        }
        <hui-entity-picker-table
          .narrow=${this.narrow}
          .entities=${this._unusedEntities}
          @selected-changed=${this._handleSelectedChanged}
        ></hui-entity-picker-table>
      </div>
      <div
        class="fab ${classMap({
          selected: this._selectedEntities.length,
        })}"
      >
        <ha-button size="l" @click=${this._addToLovelaceView}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._localize("ui.panel.lovelace.editor.edit_card.add")}
        </ha-button>
      </div>
    `;
  }

  private _getUnusedEntities(): void {
    if (!this._states || !this.lovelace) {
      return;
    }
    this._selectedEntities = [];
    const unusedEntities = computeUnusedEntities(this._states, this._config!);
    this._unusedEntities = [...unusedEntities].sort();
  }

  private _handleSelectedChanged(ev: CustomEvent): void {
    this._selectedEntities = ev.detail.selectedEntities;
  }

  private _saveConfig = async (config: LovelaceConfig): Promise<void> => {
    await this.lovelace.saveConfig(config);
    showSaveSuccessToast(this, this._localize);
  };

  private _addToLovelaceView(): void {
    if (!this._states || !this._formatters) {
      return;
    }
    const cardConfig = computeCards(
      this._states,
      this._formatters.formatEntityName,
      this._selectedEntities,
      {}
    );
    const sectionConfig = computeSection(this._selectedEntities, {});

    if (this.lovelace.config.views.length === 1) {
      showSuggestCardDialog(this, {
        lovelaceConfig: this.lovelace.config!,
        saveConfig: this._saveConfig,
        path: ["views", 0],
        entities: this._selectedEntities,
        cardConfig,
        sectionConfig,
      });
      return;
    }
    showSelectViewDialog(this, {
      lovelaceConfig: this.lovelace.config,
      allowDashboardChange: false,
      viewSelectedCallback: (_urlPath, _selectedDashConfig, viewIndex) => {
        showSuggestCardDialog(this, {
          lovelaceConfig: this.lovelace.config!,
          saveConfig: this._saveConfig,
          path: ["views", viewIndex],
          entities: this._selectedEntities,
          cardConfig,
          sectionConfig,
        });
      },
    });
  }

  static styles = css`
    :host {
      overflow: hidden;
    }
    .container {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    ha-card {
      --ha-card-box-shadow: none;
      --ha-card-border-radius: var(--ha-border-radius-square);
    }
    hui-entity-picker-table {
      flex-grow: 1;
    }
    .fab {
      position: sticky;
      float: var(--float-end);
      right: calc(16px + var(--safe-area-inset-right));
      bottom: calc(16px + var(--safe-area-inset-bottom));
      inset-inline-end: calc(16px + var(--safe-area-inset-right));
      inset-inline-start: initial;
      z-index: 1;
    }
    ha-button {
      position: relative;
      bottom: calc(-80px - var(--safe-area-inset-bottom));
      transition: bottom 0.3s;
      --ha-button-box-shadow: var(--ha-box-shadow-l);
    }
    .fab.selected ha-button {
      bottom: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-unused-entities": HuiUnusedEntities;
  }
}
