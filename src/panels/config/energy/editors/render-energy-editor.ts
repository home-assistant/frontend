import { html, nothing } from "lit";
import type { EnergyEditorConfig } from "./energy-editor";
import "./ha-energy-battery-source-editor";
import "./ha-energy-device-editor";
import "./ha-energy-fixed-cost-editor";
import "./ha-energy-gas-source-editor";
import "./ha-energy-heat-source-editor";
import "./ha-energy-grid-source-editor";
import "./ha-energy-home-source-editor";
import "./ha-energy-solar-source-editor";
import "./ha-energy-water-gas-heat-device-editor";
import "./ha-energy-water-source-editor";

export const renderEnergyEditor = (config: EnergyEditorConfig) => {
  switch (config.kind) {
    case "grid":
      return html`<ha-energy-grid-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-grid-source-editor>`;
    case "solar":
      return html`<ha-energy-solar-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-solar-source-editor>`;
    case "home":
      return html`<ha-energy-home-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-home-source-editor>`;
    case "battery":
      return html`<ha-energy-battery-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-battery-source-editor>`;
    case "device":
      return html`<ha-energy-device-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-device-editor>`;
    case "gas":
      return html`<ha-energy-gas-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-gas-source-editor>`;
    case "heat":
      return html`<ha-energy-heat-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-heat-source-editor>`;
    case "water":
      return html`<ha-energy-water-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-water-source-editor>`;
    case "water_gas_heat_device":
      return html`<ha-energy-water-gas-heat-device-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-water-gas-heat-device-editor>`;
    case "fixed_cost":
      return html`<ha-energy-fixed-cost-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-fixed-cost-editor>`;
    default:
      return nothing;
  }
};
