import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import "../../../components/ha-card";
import type { HomeAssistant } from "../../../types";
import type { LovelaceCard } from "../types";
import type { FireRiskCardConfig } from "./types";

@customElement("hui-fire-risk-card")
export class HuiFireRiskCard extends LitElement implements LovelaceCard {
  @property({ attribute: false })
  public hass!: HomeAssistant;

  @state()
  private _config?: FireRiskCardConfig;

  public setConfig(config: FireRiskCardConfig): void {
    if (!config.entity) {
      throw new Error("An entity must be specified");
    }

    this._config = config;
  }

  public getCardSize(): number {
    return 4;
  }

  protected render() {
    if (!this._config || !this.hass) {
      return nothing;
    }

    const entity = this.hass.states[this._config.entity];

    return html`
      <ha-card .header=${this._config.title ?? "Fire risk"}>
        <div class="card-content">
          <p>Fire Risk Card</p>
          <p>Risk level: ${entity?.state ?? "Unavailable"}</p>
          <p>
            Fire Weather Index:
            ${entity?.attributes.fire_weather_index ?? "Unavailable"}
          </p>
        </div>
      </ha-card>
    `;
  }
}
