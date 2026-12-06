import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import "../../../components/ha-card";
import "../../../components/map/ha-map";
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
    return 6;
  }

  protected render() {
    if (!this._config || !this.hass) {
      return nothing;
    }

    const entity = this.hass.states[this._config.entity];

    const latitude = entity?.attributes.latitude;
    const longitude = entity?.attributes.longitude;

    const hasLocation =
      typeof latitude === "number" &&
      typeof longitude === "number" &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude);

    return html`
      <ha-card .header=${this._config.title ?? "Fire risk"}>
        <div class="risk-information">
          <div class="risk-item">
            <span class="label">Risk level</span>
            <span class="value"> ${entity?.state ?? "Unavailable"} </span>
          </div>

          <div class="risk-item">
            <span class="label">Fire Weather Index</span>
            <span class="value">
              ${entity?.attributes.fire_weather_index ?? "Unavailable"}
            </span>
          </div>
        </div>

        ${
          hasLocation
            ? html`
                <ha-map
                  .entities=${[
                    {
                      entity_id: this._config.entity,
                      color: "red",
                      label_mode: "attribute",
                      attribute: "fire_weather_index",
                    },
                  ]}
                  .zoom=${14}
                  .autoFit=${true}
                  .fitZones=${false}
                ></ha-map>
              `
            : html` <div class="card-content">Location unavailable</div> `
        }
      </ha-card>
    `;
  }

  static styles = css`
    ha-card {
      overflow: hidden;
    }

    .risk-information {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      padding: 0 16px 20px;
    }

    .risk-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow-wrap: anywhere;
    }

    .label {
      color: var(--secondary-text-color);
      font-size: 14px;
    }

    .value {
      color: var(--primary-text-color);
      font-size: 24px;
      font-weight: 500;
    }

    ha-map {
      display: block;
      height: 300px;
      --ha-marker-color: #ef4444;
      --ha-marker-background: #ef4444;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-fire-risk-card": HuiFireRiskCard;
  }
}
