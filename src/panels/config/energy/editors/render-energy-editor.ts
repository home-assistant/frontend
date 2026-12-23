import { html, nothing } from "lit";
import type { EnergyEditorConfig } from "./energy-editor";
import "./ha-energy-battery-source-editor";
import "./ha-energy-device-editor";
import "./ha-energy-fixed-cost-editor";
import "./ha-energy-grid-source-editor";
import "./ha-energy-home-source-editor";
import "./ha-energy-solar-source-editor";
import "./ha-energy-resource-source-editor";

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
    case "resource":
      return html`<ha-energy-resource-source-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-resource-source-editor>`;
    case "fixed_cost":
      return html`<ha-energy-fixed-cost-editor
        class="energy-editor"
        .params=${config.params}
      ></ha-energy-fixed-cost-editor>`;
    default:
      return nothing;
  }
};
