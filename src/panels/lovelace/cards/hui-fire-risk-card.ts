import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { findEntities } from "../common/find-entities";
import {
  getFireRiskColor,
  getFireRiskLocation,
  getFireWeatherIndex,
  isFireRiskAvailable,
  isFireRiskLevel,
  isFireRiskEntity,
} from "../../../data/fire-risk";
import { formatNumber } from "../../../common/number/format_number";
import "../../../components/ha-card";
import "../../../components/map/ha-map";
import type { HaMapEntity } from "../../../components/map/ha-map";
import type { HomeAssistant } from "../../../types";
import type { LovelaceCard } from "../types";
import type { FireRiskCardConfig } from "./types";
import type { FireRiskEntity } from "../../../data/fire-risk";

@customElement("hui-fire-risk-card")
export class HuiFireRiskCard extends LitElement implements LovelaceCard {
  @property({ attribute: false })
  public hass!: HomeAssistant;

  @state()
  private _config?: FireRiskCardConfig;

  public static async getConfigElement() {
    await import("../editor/config-elements/hui-fire-risk-card-editor");

    return document.createElement("hui-fire-risk-card-editor");
  }
  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): FireRiskCardConfig {
    const foundEntities = findEntities(
      hass,
      1,
      entities,
      entitiesFallback,
      ["sensor"],
      isFireRiskEntity
    );

    return {
      type: "fire-risk",
      entity: foundEntities[0] || "",
    };
  }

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
    const entity: FireRiskEntity | undefined =
      this.hass.states[this._config.entity];

    const location = getFireRiskLocation(entity);
    const available = isFireRiskAvailable(entity);
    const riskColor = getFireRiskColor(entity?.state);
    const fireWeatherIndex = getFireWeatherIndex(entity);
    const translationPrefix = "ui.panel.lovelace.editor.card.fire-risk";

    const riskLevel = entity?.state;

    let riskLabel = "Unavailable";

    if (riskLevel === "unknown") {
      riskLabel = "Unknown";
    } else if (available && isFireRiskLevel(riskLevel)) {
      riskLabel =
        riskLevel.charAt(0).toUpperCase() +
        riskLevel.slice(1).replace(/_/g, " ");
    }

    const showMap = location !== undefined;

    return html`
      <ha-card .header=${this._config.title ?? "Fire risk"}>
        <div class="risk-information">
          <div class="risk-item">
            <span class="label">Risk level</span>
            <span class="value" style=${styleMap({ color: riskColor })}>
              ${riskLabel}
            </span>
          </div>

          <div class="risk-item">
            <span class="label">
              ${this.hass.localize(`${translationPrefix}.fire_weather_index`)}
            </span>
            <span class="value">
              ${
                fireWeatherIndex !== undefined
                  ? formatNumber(fireWeatherIndex, this.hass.locale)
                  : this.hass.localize(`${translationPrefix}.unavailable`)
              }
            </span>
          </div>
        </div>

        ${
          showMap
            ? html`
                <ha-map
                  style=${styleMap({
                    "--ha-marker-color": riskColor,
                    "--ha-marker-background": riskColor,
                  })}
                  .entities=${
                    [
                      {
                        entity_id: this._config.entity,
                        color: riskColor,
                        label_mode:
                          fireWeatherIndex !== undefined ? "attribute" : "name",
                        attribute:
                          fireWeatherIndex !== undefined
                            ? "fire_weather_index"
                            : undefined,
                      },
                    ] satisfies HaMapEntity[]
                  }
                  .zoom=${14}
                  .autoFit=${true}
                  .fitZones=${false}
                ></ha-map>
              `
            : html`
                <div class="card-content">
                  ${
                    !available || !isFireRiskLevel(riskLevel)
                      ? "Fire risk data unavailable"
                      : "Location unavailable"
                  }
                </div>
              `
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
    }
    .card-content {
      padding: 16px;
      color: var(--secondary-text-color);
      text-align: center;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-fire-risk-card": HuiFireRiskCard;
  }
}
