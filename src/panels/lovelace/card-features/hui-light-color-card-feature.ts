import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { computeDomain } from "../../../common/entity/compute_domain";
import { stateActive } from "../../../common/entity/state_active";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { PendingValueSync } from "../../../common/util/pending-value-sync";
import "../../../components/ha-control-button";
import "../../../components/ha-control-scrubber";
import "../../../components/ha-control-slider";
import { apiContext, internationalizationContext } from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import {
  lightIsInColorMode,
  lightSupportsColor,
  type LightEntity,
} from "../../../data/light";
import type { FrontendLocaleData } from "../../../data/translation";
import type { HomeAssistant, HomeAssistantApi } from "../../../types";
import type { LovelaceCardFeature, LovelaceCardFeatureEditor } from "../types";
import { cardFeatureStyles } from "./common/card-feature-styles";
import {
  DEFAULT_LIGHT_COLOR_CONTROLS,
  type LightColorCardFeatureConfig,
  type LovelaceCardFeatureContext,
} from "./types";

type ColorAxis = "hue" | "saturation";

const HUE_GRADIENT = Array.from(
  { length: 7 },
  (_, i) => `hsl(${i * 60} 100% 50%)`
).join(", ");

export const supportsLightColorCardFeatureFromState = (
  stateObj: HassEntityState
) => {
  const domain = computeDomain(stateObj.entity_id);
  return domain === "light" && lightSupportsColor(stateObj);
};

export const supportsLightColorCardFeature = (
  hass: HomeAssistant,
  context: LovelaceCardFeatureContext
) => {
  const stateObj = context.entity_id
    ? hass.states[context.entity_id]
    : undefined;
  if (!stateObj) return false;
  return supportsLightColorCardFeatureFromState(stateObj);
};

@customElement("hui-light-color-card-feature")
class HuiLightColorCardFeature
  extends LitElement
  implements LovelaceCardFeature
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: LightEntity | null;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @consume({
    context: internationalizationContext,
    subscribe: true,
    transform: ({ locale }) => locale,
  })
  private _locale?: FrontendLocaleData;

  @state() private _config?: LightColorCardFeatureConfig;

  @state() private _expanded: ColorAxis = "hue";

  @state() private _liveHue?: number;

  /** The last color sent, until the light reports its state again. */
  @state() private _pendingColor?: [number, number];

  private _pendingSync = new PendingValueSync();

  @query(".axis.expanded > *") private _expandedControl?: HTMLElement;

  private _focusExpanded = false;

  static getStubConfig(): LightColorCardFeatureConfig {
    return {
      type: "light-color",
    };
  }

  public static async getConfigElement(): Promise<LovelaceCardFeatureEditor> {
    await import("../editor/config-elements/hui-light-color-card-feature-editor");
    return document.createElement("hui-light-color-card-feature-editor");
  }

  public setConfig(config: LightColorCardFeatureConfig): void {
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
      !supportsLightColorCardFeatureFromState(this._stateObj)
    ) {
      return nothing;
    }

    const hsColor = this._pendingColor ?? this._stateObj.attributes.hs_color;
    const hue = hsColor?.[0];
    const saturation = hsColor?.[1];

    const previewHue = this._liveHue ?? hue;
    const saturationGradient =
      previewHue == null
        ? "hsl(0 0% 100%), hsl(0 0% 50%)"
        : `hsl(${previewHue} 0% 100%), hsl(${previewHue} 100% 50%)`;

    const controls = this._config.controls ?? DEFAULT_LIGHT_COLOR_CONTROLS;
    const showHue = controls !== "saturation";
    const showSaturation = controls !== "hue";
    const single = !(showHue && showSaturation);

    const disabled = this._stateObj.state === UNAVAILABLE;
    const inactive = !disabled && !stateActive(this._stateObj);
    const showHandle = hsColor != null;
    const hueLabel = this._localize("ui.card.light.hue");
    const saturationLabel = this._localize("ui.card.light.saturation");

    return html`
      <div class=${classMap({ container: true, inactive })}>
        ${
          showHue
            ? this._renderAxis({
                axis: "hue",
                expanded: single || this._expanded === "hue",
                gradient: HUE_GRADIENT,
                previewPosition: (hue ?? 0) / 360,
                label: hueLabel,
                disabled,
                control: html`
                  <ha-control-scrubber
                    .value=${hue}
                    round-value
                    wrap
                    .showHandle=${showHandle}
                    .disabled=${disabled}
                    @value-changed=${this._hueChanged}
                    @slider-moved=${this._hueMoved}
                    .label=${hueLabel}
                    min="0"
                    max="360"
                    unit="°"
                    .locale=${this._locale}
                  ></ha-control-scrubber>
                `,
              })
            : nothing
        }
        ${
          showSaturation
            ? this._renderAxis({
                axis: "saturation",
                expanded: single || this._expanded === "saturation",
                gradient: saturationGradient,
                label: saturationLabel,
                disabled,
                control: html`
                  <ha-control-slider
                    .value=${saturation}
                    mode="cursor"
                    round-value
                    .showHandle=${showHandle}
                    .disabled=${disabled}
                    @value-changed=${this._saturationChanged}
                    .label=${saturationLabel}
                    min="0"
                    max="100"
                    unit="%"
                    .locale=${this._locale}
                  ></ha-control-slider>
                `,
              })
            : nothing
        }
      </div>
    `;
  }

  private _renderAxis(options: {
    axis: ColorAxis;
    expanded: boolean;
    gradient: string;
    previewPosition?: number;
    label: string;
    disabled: boolean;
    control: TemplateResult;
  }) {
    return html`
      <div
        class=${classMap({
          axis: true,
          [options.axis]: true,
          expanded: options.expanded,
        })}
        style=${styleMap({
          "--gradient": options.gradient,
          "--preview-position": options.previewPosition,
        })}
      >
        ${
          options.expanded
            ? options.control
            : html`
                <ha-control-button
                  .label=${options.label}
                  .disabled=${options.disabled}
                  data-axis=${options.axis}
                  @click=${this._expand}
                >
                  <div class="preview">
                    <div class="preview-track"></div>
                  </div>
                </ha-control-button>
              `
        }
      </div>
    `;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    const oldContext = changedProps.get("context") as
      LovelaceCardFeatureContext | undefined;
    // The state of a new entity is only set after willUpdate
    if (
      changedProps.has("context") &&
      oldContext?.entity_id !== this.context?.entity_id
    ) {
      this._pendingSync.reset();
      this._pendingColor = undefined;
    } else if (
      changedProps.has("_stateObj") &&
      this._pendingSync.shouldSync()
    ) {
      this._pendingColor = undefined;
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (this._focusExpanded && changedProps.has("_expanded")) {
      this._focusExpanded = false;
      this._expandedControl?.focus();
    }
  }

  private _expand(ev: Event) {
    ev.stopPropagation();
    this._focusExpanded = true;
    this._expanded = (ev.currentTarget as HTMLElement).dataset
      .axis as ColorAxis;
  }

  private _hueMoved = (ev: CustomEvent) => {
    ev.stopPropagation();
    this._liveHue = ev.detail.value;
  };

  private _hueChanged = (ev: CustomEvent) => {
    ev.stopPropagation();
    const saturation = (this._pendingColor ??
      this._stateObj!.attributes.hs_color)?.[1];
    const keepSaturation =
      saturation && (this._pendingColor || lightIsInColorMode(this._stateObj!));
    this._setColor([ev.detail.value, keepSaturation ? saturation : 100]);
  };

  private _saturationChanged = (ev: CustomEvent) => {
    ev.stopPropagation();
    const hue =
      (this._pendingColor ?? this._stateObj!.attributes.hs_color)?.[0] ?? 0;
    this._setColor([hue, ev.detail.value]);
  };

  private _setColor(hsColor: [number, number]) {
    this._pendingColor = hsColor;
    this._pendingSync.run(
      () =>
        this._api.callService("light", "turn_on", {
          entity_id: this._stateObj!.entity_id,
          hs_color: hsColor,
        }),
      () => {
        this._pendingColor = undefined;
      }
    );
  }

  static get styles() {
    return [
      cardFeatureStyles,
      css`
        .container {
          --hue-track-width: max(
            100% * 12 * var(--feature-columns, 1) / var(--column-size, 12),
            var(--feature-height) * 3
          );
          display: flex;
          align-items: stretch;
          gap: var(--feature-button-spacing);
          height: var(--feature-height);
        }
        .axis {
          position: relative;
          min-width: 0;
          flex: 0 0 var(--feature-height);
          transition: flex var(--ha-animation-duration-normal) ease-in-out;
        }
        .axis.expanded {
          flex: 1 1 0;
        }
        ha-control-scrubber {
          --control-scrubber-background: linear-gradient(
            to right,
            var(--gradient)
          );
          --control-scrubber-track-width: var(--hue-track-width);
          --control-scrubber-background-opacity: var(--gradient-opacity, 1);
        }
        ha-control-slider {
          --control-slider-background: linear-gradient(
            to right,
            var(--gradient)
          );
          --control-slider-background-opacity: var(--gradient-opacity, 1);
          --control-slider-inset-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.08);
        }
        ha-control-slider:dir(rtl) {
          --control-slider-background: linear-gradient(
            to left,
            var(--gradient)
          );
        }
        ha-control-button {
          width: 100%;
          height: 100%;
          --control-button-padding: 0;
        }
        .preview {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          border-radius: inherit;
          background: linear-gradient(to right, var(--gradient));
          opacity: var(--gradient-opacity, 1);
        }
        .hue .preview-track {
          position: absolute;
          top: 0;
          left: 50%;
          height: 100%;
          width: calc(3 * var(--hue-track-width));
          background: linear-gradient(to right, var(--gradient));
          background-size: calc(100% / 3) 100%;
          background-repeat: repeat-x;
          transform: translateX(
            calc((1 + var(--preview-position, 0)) * -100% / 3)
          );
        }
        .saturation .preview {
          box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.08);
        }
        .saturation .preview:dir(rtl) {
          background: linear-gradient(to left, var(--gradient));
        }
        .inactive .axis {
          filter: saturate(0.5);
          --gradient-opacity: 0.4;
        }
        ha-control-button[disabled] .preview {
          opacity: 0.2;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-light-color-card-feature": HuiLightColorCardFeature;
  }
}
