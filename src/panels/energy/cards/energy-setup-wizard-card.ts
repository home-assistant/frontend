import type { ContextType } from "@lit/context";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { fireEvent } from "../../../common/dom/fire_event";
import {
  apiContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import type { EnergyInfo, EnergyPreferences } from "../../../data/energy";
import { getEnergyInfo, saveEnergyPreferences } from "../../../data/energy";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../../resources/styles";
import "../../config/energy/components/ha-energy-battery-settings";
import "../../config/energy/components/ha-energy-device-settings";
import "../../config/energy/components/ha-energy-grid-settings";
import "../../config/energy/components/ha-energy-solar-settings";
import "../../config/energy/components/ha-energy-resource-settings";
import "../../../components/ha-button";
import type { Lovelace, LovelaceCard } from "../../lovelace/types";
import { getResourceDevices } from "../../../data/energy-resources";

// Grid, solar, battery, gas, water, and individual devices
const STEPS = 6;

@customElement("energy-setup-wizard-card")
export class EnergySetupWizard extends LitElement implements LovelaceCard {
  @property({ attribute: false }) public lovelace?: Lovelace;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state() private _info?: EnergyInfo;

  @state() private _step = 0;

  @state() private _preferences: EnergyPreferences = {
    sources: [],
    devices: [],
    fixed_costs: [],
  };

  public getCardSize() {
    return 10;
  }

  public setConfig(config: LovelaceCardConfig) {
    if (config.preferences) {
      this._preferences = config.preferences;
    }
  }

  protected firstUpdated() {
    this._i18n.loadFragmentTranslation("config");
    this._fetchconfig();
  }

  protected render(): TemplateResult {
    return html`
      <p>
        ${this._i18n.localize("ui.panel.energy.setup.step", {
          step: this._step + 1,
          steps: STEPS,
        })}
      </p>
      ${
        this._step === 0
          ? html`<ha-energy-grid-settings
              .preferences=${this._preferences}
              @value-changed=${this._prefsChanged}
            ></ha-energy-grid-settings>`
          : this._step === 1
            ? html`<ha-energy-solar-settings
                .preferences=${this._preferences}
                .info=${this._info}
                @value-changed=${this._prefsChanged}
              ></ha-energy-solar-settings>`
            : this._step === 2
              ? html`<ha-energy-battery-settings
                  .preferences=${this._preferences}
                  @value-changed=${this._prefsChanged}
                ></ha-energy-battery-settings>`
              : this._step === 3
                ? html`<ha-energy-resource-settings
                    .resource=${"gas"}
                    .preferences=${this._preferences}
                    @value-changed=${this._prefsChanged}
                  ></ha-energy-resource-settings>`
                : this._step === 4
                  ? html`<ha-energy-resource-settings
                      .resource=${"water"}
                      .preferences=${this._preferences}
                      @value-changed=${this._prefsChanged}
                    ></ha-energy-resource-settings>`
                  : html`<ha-energy-device-settings
                      .resource=${"electricity"}
                      .preferences=${this._preferences}
                      @value-changed=${this._prefsChanged}
                    ></ha-energy-device-settings>`
      }
      <div class="buttons">
        ${
          this._step > 0
            ? html`<ha-button appearance="plain" @click=${this._back}
                >${this._i18n.localize("ui.panel.energy.setup.back")}</ha-button
              >`
            : html`<div></div>`
        }
        ${
          this._step < STEPS - 1
            ? html`<ha-button @click=${this._next}
                >${this._i18n.localize("ui.panel.energy.setup.next")}</ha-button
              >`
            : html`<ha-button @click=${this._setupDone}>
                ${this._i18n.localize("ui.panel.energy.setup.done")}
              </ha-button>`
        }
      </div>
    `;
  }

  private async _fetchconfig() {
    this._info = await getEnergyInfo(this._api.callWS);
  }

  private _prefsChanged(ev: CustomEvent) {
    this._preferences = ev.detail.value;
  }

  private _back() {
    if (this._step === 0) {
      return;
    }
    this._step--;
  }

  private _next() {
    if (this._step === STEPS - 1) {
      return;
    }
    this._step++;
  }

  private async _setupDone() {
    if (!this._preferences) {
      return;
    }
    // User made no selections during setup
    if (
      getResourceDevices(this._preferences, "electricity").length === 0 &&
      this._preferences.sources.length === 0
    ) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.energy.setup.no_statistics_selected_title"
        ),
        text: this._i18n.localize(
          "ui.panel.energy.setup.no_statistics_selected_description"
        ),
      });
      return;
    }
    try {
      this._preferences = await saveEnergyPreferences(
        this._api.callWS,
        this._connection.connection,
        this._ui.panelUrl,
        this._preferences
      );
    } catch (err: any) {
      showAlertDialog(this, { title: `Failed to save config: ${err.message}` });
    }
    fireEvent(this, "reload-energy-panel");
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
          padding: 16px;
          max-width: 700px;
          margin: 0 auto;
        }
        ha-button {
          margin-top: 8px;
        }
        .buttons {
          display: flex;
          justify-content: space-between;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "energy-setup-wizard-card": EnergySetupWizard;
  }
}
