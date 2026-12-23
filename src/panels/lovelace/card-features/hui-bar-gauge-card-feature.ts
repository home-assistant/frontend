import type { HassEntityState } from "home-assistant-js-websocket";
import { css, LitElement, nothing, html } from "lit";
import { ifDefined } from "lit/directives/if-defined";
import { customElement, property, state } from "lit/decorators";
import { computeCssColor } from "../../../common/color/compute-color";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { computeDomain } from "../../../common/entity/compute_domain";
import { isNumericFromAttributes } from "../../../common/number/format_number";
import type { HomeAssistant } from "../../../types";
import type { LovelaceCardFeature, LovelaceCardFeatureEditor } from "../types";
import type {
  LovelaceCardFeatureContext,
  BarGaugeCardFeatureConfig,
} from "./types";

const supportsBarGaugeCardFeatureFromState = (stateObj: HassEntityState) => {
  const domain = computeDomain(stateObj.entity_id);
  return domain === "sensor" && isNumericFromAttributes(stateObj.attributes);
};

export const supportsBarGaugeCardFeature = (
  hass: HomeAssistant,
  context: LovelaceCardFeatureContext
) => {
  const stateObj = context.entity_id
    ? hass.states[context.entity_id]
    : undefined;
  if (!stateObj) return false;
  return supportsBarGaugeCardFeatureFromState(stateObj);
};

export const severityMap = {
  red: "var(--error-color)",
  green: "var(--success-color)",
  yellow: "var(--warning-color)",
};

const computeSeverityColor = (
  severity: BarGaugeCardFeatureConfig["severity"],
  value: number
): string | undefined => {
  let best: { level: number; color: string } | undefined;
  for (const [key, level] of Object.entries(severity ?? {})) {
    if (
      key in severityMap &&
      typeof level === "number" &&
      value >= level &&
      (!best || level >= best.level)
    ) {
      best = { level, color: severityMap[key] };
    }
  }
  return best?.color;
};

const computeSegmentColor = (
  segments: BarGaugeCardFeatureConfig["segments"],
  value: number
): string | undefined => {
  const color = segments
    ?.filter((segment) => value >= segment.from)
    .sort((a, b) => a.from - b.from)
    .pop()?.color;
  return color && computeCssColor(color);
};

@customElement("hui-bar-gauge-card-feature")
class HuiBarGaugeCardFeature extends LitElement implements LovelaceCardFeature {
  @property({ attribute: false }) public context!: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntityState | null;

  @state() private _config?: BarGaugeCardFeatureConfig;

  static getStubConfig(): BarGaugeCardFeatureConfig {
    return {
      type: "bar-gauge",
    };
  }

  public static async getConfigElement(): Promise<LovelaceCardFeatureEditor> {
    await import("../editor/config-elements/hui-bar-gauge-card-feature-editor");
    return document.createElement("hui-bar-gauge-card-feature-editor");
  }

  public setConfig(config: BarGaugeCardFeatureConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  render() {
    if (
      !this._config ||
      !this.context ||
      !this._stateObj ||
      !supportsBarGaugeCardFeatureFromState(this._stateObj)
    ) {
      return nothing;
    }
    const stateObj = this._stateObj;
    const min = this._config.min ?? 0;
    const max = this._config.max ?? 100;
    const value = parseFloat(stateObj.state);

    if (isNaN(value) || min >= max) {
      return nothing;
    }

    const percentage = Math.max(
      0,
      Math.min(100, ((value - min) / (max - min)) * 100)
    );
    const color = this._config.segments
      ? computeSegmentColor(this._config.segments, value)
      : computeSeverityColor(this._config.severity, value);
    const style = color ? `--feature-color: ${color}` : undefined;

    return html`<div style="width: ${percentage}%; ${style ?? ""}"></div>
      <div class="bar-gauge-background" style=${ifDefined(style)}></div>`;
  }

  static styles = css`
    :host {
      display: flex;
      width: 100%;
      height: var(--feature-height);
      border-radius: var(--feature-border-radius);
      overflow: hidden;
      pointer-events: none !important;
    }
    :host > div {
      height: 100%;
      background-color: var(--feature-color);
      transition: width 180ms ease-in-out;
    }
    .bar-gauge-background {
      flex: 1;
      opacity: 0.2;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-bar-gauge-card-feature": HuiBarGaugeCardFeature;
  }
}
