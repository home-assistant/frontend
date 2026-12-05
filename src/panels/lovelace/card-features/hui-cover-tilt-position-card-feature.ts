import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../../common/decorators/consume";
import { computeCssColor } from "../../../common/color/compute-color";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { computeAttributeNameDisplay } from "../../../common/entity/compute_attribute_display";
import { computeDomain } from "../../../common/entity/compute_domain";
import { stateColorCss } from "../../../common/entity/state_color";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-control-slider";
import type { CoverEntity } from "../../../data/cover";
import {
  coverSupportsTiltPosition,
  coverTiltOpenness,
} from "../../../data/cover";
import {
  apiContext,
  entitiesContext,
  internationalizationContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import { DOMAIN_ATTRIBUTES_UNITS } from "../../../data/entity/entity_attributes";
import type { FrontendLocaleData } from "../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantInternationalization,
} from "../../../types";
import type { LovelaceCardFeature } from "../types";
import { cardFeatureStyles } from "./common/card-feature-styles";
import type {
  CoverTiltPositionCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "./types";

const SLAT_COUNT = 24;
const MIN_SLAT_WIDTH = 0.2;

const computeTiltGradient = (stateObj: CoverEntity) => {
  const stops: string[] = [];

  for (let i = 0; i < SLAT_COUNT; i++) {
    const tilt = ((i + 0.5) / SLAT_COUNT) * 100;
    const closedness = 1 - coverTiltOpenness(stateObj, tilt) / 100;
    const width = MIN_SLAT_WIDTH + (1 - MIN_SLAT_WIDTH) * closedness;
    const slatStart = ((i + (1 - width) / 2) / SLAT_COUNT) * 100;
    const slatEnd = ((i + (1 + width) / 2) / SLAT_COUNT) * 100;

    stops.push(
      `transparent ${slatStart}%`,
      `var(--control-slider-color) ${slatStart}%`,
      `var(--control-slider-color) ${slatEnd}%`,
      `transparent ${slatEnd}%`
    );
  }

  return stops.join(", ");
};

const supportsCoverTiltPositionCardFeatureFromState = (
  stateObj: HassEntityState
) => {
  const domain = computeDomain(stateObj.entity_id);
  return (
    domain === "cover" && coverSupportsTiltPosition(stateObj as CoverEntity)
  );
};

export const supportsCoverTiltPositionCardFeature = (
  hass: HomeAssistant,
  context: LovelaceCardFeatureContext
) => {
  const stateObj = context.entity_id
    ? hass.states[context.entity_id]
    : undefined;
  if (!stateObj) return false;
  return supportsCoverTiltPositionCardFeatureFromState(stateObj);
};

@customElement("hui-cover-tilt-position-card-feature")
class HuiCoverTiltPositionCardFeature
  extends LitElement
  implements LovelaceCardFeature
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @property({ attribute: false }) public color?: string;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: CoverEntity;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: HomeAssistant["entities"];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, FrontendLocaleData>({
    transformer: ({ locale }) => locale,
  })
  private _locale?: FrontendLocaleData;

  @state() private _config?: CoverTiltPositionCardFeatureConfig;

  static getStubConfig(): CoverTiltPositionCardFeatureConfig {
    return {
      type: "cover-tilt-position",
    };
  }

  public setConfig(config: CoverTiltPositionCardFeatureConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  protected render() {
    if (
      !this._config ||
      !this.context ||
      !this._stateObj ||
      !supportsCoverTiltPositionCardFeatureFromState(this._stateObj)
    ) {
      return nothing;
    }

    const percentage = this._stateObj.attributes.current_tilt_position ?? 0;

    const value = Math.max(Math.round(percentage), 0);

    const openColor = stateColorCss(this._stateObj, "open");

    const color = this.color
      ? computeCssColor(this.color)
      : stateColorCss(this._stateObj);

    const style = {
      "--feature-color": color,
      // Use open color for inactive state to avoid grey slider that looks disabled
      "--state-cover-inactive-color": openColor,
    };

    const gradientStyle = {
      "--tilt-gradient": computeTiltGradient(this._stateObj),
    };

    return html`
      <ha-control-slider
        style=${styleMap(style)}
        .value=${value}
        min="0"
        max="100"
        mode="cursor"
        inverted
        @value-changed=${this._valueChanged}
        .label=${computeAttributeNameDisplay(
          this._localize,
          this._stateObj,
          this._entities,
          "current_tilt_position"
        )}
        .disabled=${this._stateObj!.state === UNAVAILABLE}
        .unit=${DOMAIN_ATTRIBUTES_UNITS.cover.current_tilt_position}
        .locale=${this._locale}
      >
        <div
          slot="background"
          class="gradient"
          style=${styleMap(gradientStyle)}
        ></div
      ></ha-control-slider>
    `;
  }

  private _valueChanged(ev: HASSDomEvent<HASSDomEvents["value-changed"]>) {
    const { value } = ev.detail;
    if (typeof value !== "number" || isNaN(value)) return;

    this._api.callService("cover", "set_cover_tilt_position", {
      entity_id: this._stateObj!.entity_id,
      tilt_position: value,
    });
  }

  static get styles() {
    return [
      cardFeatureStyles,
      css`
        .gradient {
          background: linear-gradient(to left, var(--tilt-gradient));
          opacity: 0.6;
        }
        .gradient:dir(rtl) {
          background: linear-gradient(to right, var(--tilt-gradient));
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-cover-tilt-position-card-feature": HuiCoverTiltPositionCardFeature;
  }
}
