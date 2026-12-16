import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { computeAttributeNameDisplay } from "../../../common/entity/compute_attribute_display";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import { stateActive } from "../../../common/entity/state_active";
import { supportsFeature } from "../../../common/entity/supports-feature";
import { formatNumber } from "../../../common/number/format_number";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-control-select";
import type { ControlSelectOption } from "../../../components/ha-control-select";
import "../../../components/ha-control-slider";
import {
  apiContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import { DOMAIN_ATTRIBUTES_UNITS } from "../../../data/entity/entity_attributes";
import type { FanEntity, FanSpeed } from "../../../data/fan";
import {
  computeFanSpeedIcon,
  computeFanSpeeds,
  FanEntityFeature,
  fanPercentageToSpeed,
  fanSpeedToPercentage,
  isNumberedFanSpeed,
  resolveFanSpeedStyle,
} from "../../../data/fan";
import type { FrontendLocaleData } from "../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../types";
import type { LovelaceCardFeature, LovelaceCardFeatureEditor } from "../types";
import { cardFeatureStyles } from "./common/card-feature-styles";
import type {
  FanSpeedCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "./types";

// WCAG 2.2 AA target size, feature buttons have no gap between them
const SPEED_BUTTON_MIN_WIDTH = 24;

const supportsFanSpeedCardFeatureFromState = (stateObj: HassEntityState) => {
  const domain = computeDomain(stateObj.entity_id);
  return (
    domain === "fan" && supportsFeature(stateObj, FanEntityFeature.SET_SPEED)
  );
};

export const supportsFanSpeedCardFeature = (
  hass: HomeAssistant,
  context: LovelaceCardFeatureContext
) => {
  const stateObj = context.entity_id
    ? hass.states[context.entity_id]
    : undefined;
  if (!stateObj) return false;
  return supportsFanSpeedCardFeatureFromState(stateObj);
};

@customElement("hui-fan-speed-card-feature")
class HuiFanSpeedCardFeature extends LitElement implements LovelaceCardFeature {
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: FanEntity;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: HomeAssistant["entities"];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, FrontendLocaleData>({
    transformer: ({ locale }) => locale,
  })
  private _locale?: FrontendLocaleData;

  @state() private _config?: FanSpeedCardFeatureConfig;

  private _resizeController = new ResizeController<number | undefined>(this, {
    callback: (entries: { contentRect?: { width: number } }[]) =>
      entries[0]?.contentRect?.width || undefined,
  });

  static getStubConfig(): FanSpeedCardFeatureConfig {
    return {
      type: "fan-speed",
    };
  }

  public static async getConfigElement(): Promise<LovelaceCardFeatureEditor> {
    await import("../editor/config-elements/hui-fan-speed-card-feature-editor");

    return document.createElement("hui-fan-speed-card-feature-editor");
  }

  public setConfig(config: FanSpeedCardFeatureConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  private _localizeSpeed(speed: FanSpeed) {
    if (speed === "on" || speed === "off") {
      return this._formatters.formatEntityState(this._stateObj!, speed);
    }
    if (isNumberedFanSpeed(speed)) {
      return this._localize("ui.card.fan.speed.numbered", {
        speed: formatNumber(speed, this._locale),
      });
    }
    return this._localize(`ui.card.fan.speed.${speed}`) || speed;
  }

  protected render() {
    if (
      !this._config ||
      !this.context ||
      !this._stateObj ||
      !supportsFanSpeedCardFeatureFromState(this._stateObj)
    ) {
      return nothing;
    }

    const speeds =
      resolveFanSpeedStyle(this._stateObj, this._config.style) === "buttons"
        ? computeFanSpeeds(this._stateObj)
        : undefined;

    // Fall back to the slider when the buttons do not fit the card width.
    const width = this._resizeController.value;
    const buttonsFit =
      !speeds || !width || width >= speeds.length * SPEED_BUTTON_MIN_WIDTH;

    const percentage = stateActive(this._stateObj)
      ? (this._stateObj.attributes.percentage ?? 0)
      : 0;

    if (speeds && buttonsFit) {
      const options = speeds.map<ControlSelectOption>((speed) =>
        isNumberedFanSpeed(speed)
          ? {
              value: speed,
              label: formatNumber(speed, this._locale),
              ariaLabel: this._localizeSpeed(speed),
            }
          : {
              value: speed,
              ariaLabel: this._localizeSpeed(speed),
              path: computeFanSpeedIcon(this._stateObj!, speed),
            }
      );

      const speed = fanPercentageToSpeed(this._stateObj, percentage);

      return html`
        <ha-control-select
          .options=${options}
          .value=${speed}
          @value-changed=${this._speedValueChanged}
          .label=${computeAttributeNameDisplay(
            this._localize,
            this._stateObj,
            this._entities,
            "percentage"
          )}
          .disabled=${this._stateObj!.state === UNAVAILABLE}
        >
        </ha-control-select>
      `;
    }

    const value = Math.max(Math.round(percentage), 0);

    return html`
      <ha-control-slider
        .value=${value}
        min="0"
        max="100"
        .step=${this._stateObj.attributes.percentage_step ?? 1}
        round-value
        @value-changed=${this._valueChanged}
        .label=${computeAttributeNameDisplay(
          this._localize,
          this._stateObj,
          this._entities,
          "percentage"
        )}
        .disabled=${this._stateObj!.state === UNAVAILABLE}
        .unit=${DOMAIN_ATTRIBUTES_UNITS.fan.percentage}
        .locale=${this._locale}
      ></ha-control-slider>
    `;
  }

  private _speedValueChanged(ev: HASSDomEvent<HASSDomEvents["value-changed"]>) {
    const speed = ev.detail.value as FanSpeed;

    const percentage = fanSpeedToPercentage(this._stateObj!, speed);

    this._api.callService("fan", "set_percentage", {
      entity_id: this._stateObj!.entity_id,
      percentage: percentage,
    });
  }

  private _valueChanged(ev: HASSDomEvent<HASSDomEvents["value-changed"]>) {
    const { value } = ev.detail;
    if (typeof value !== "number" || isNaN(value)) return;

    this._api.callService("fan", "set_percentage", {
      entity_id: this._stateObj!.entity_id,
      percentage: value,
    });
  }

  static get styles() {
    return [
      cardFeatureStyles,
      css`
        :host {
          display: block;
        }
        ha-control-select {
          /* Color the background to match the slider style */
          --control-select-background: var(--feature-color);
          --control-select-background-opacity: 0.2;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-fan-speed-card-feature": HuiFanSpeedCardFeature;
  }
}
