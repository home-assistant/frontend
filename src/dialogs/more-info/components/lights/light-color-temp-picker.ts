import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, noChange, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { live } from "lit/directives/live";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { rgb2hex } from "../../../../common/color/convert-color";
import {
  DEFAULT_MAX_KELVIN,
  DEFAULT_MIN_KELVIN,
  temperature2rgb,
} from "../../../../common/color/convert-light-color";
import {
  fireEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import { stateColorCss } from "../../../../common/entity/state_color";
import "../../../../components/ha-control-slider";
import {
  apiContext,
  internationalizationContext,
} from "../../../../data/context";
import { UNAVAILABLE } from "../../../../data/entity/entity";
import { DOMAIN_ATTRIBUTES_UNITS } from "../../../../data/entity/entity_attributes";
import type { LightColor, LightEntity } from "../../../../data/light";
import { lightControlValue } from "../../../../data/light";
import { LightRequestController } from "../../../../state-control/light/light-request-controller";

declare global {
  interface HASSDomEvents {
    "color-changed": LightColor;
  }
}

export const generateColorTemperatureGradient = (min: number, max: number) => {
  const count = 10;

  const gradient: [number, string][] = [];

  const step = (max - min) / count;
  const percentageStep = 1 / count;

  for (let i = 0; i < count + 1; i++) {
    const value = min + step * i;

    const hex = rgb2hex(temperature2rgb(value));
    gradient.push([percentageStep * i, hex]);
  }

  return gradient
    .map(([stop, color]) => `${color} ${(stop as number) * 100}%`)
    .join(", ");
};

@customElement("light-color-temp-picker")
class LightColorTempPicker extends LitElement {
  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @property({ attribute: false }) public stateObj!: LightEntity;

  private _requests = new LightRequestController(this, "color_temp");

  protected render() {
    if (!this.stateObj) {
      return nothing;
    }

    const minKelvin =
      this.stateObj.attributes.min_color_temp_kelvin ?? DEFAULT_MIN_KELVIN;
    const maxKelvin =
      this.stateObj.attributes.max_color_temp_kelvin ?? DEFAULT_MAX_KELVIN;

    const gradient = this._generateTemperatureGradient(minKelvin!, maxKelvin);
    const color = stateColorCss(this.stateObj);

    return html`
      <ha-control-slider
        touch-action="none"
        inverted
        vertical
        .value=${this._requests.drag ? noChange : live(this._kelvin)}
        .min=${minKelvin}
        .max=${maxKelvin}
        mode="cursor"
        @value-changed=${this._ctColorChanged}
        @slider-moved=${this._ctColorCursorMoved}
        .label=${this._i18n.localize(
          "ui.dialogs.more_info_control.light.color_temp"
        )}
        style=${styleMap({
          "--control-slider-color": color,
          "--gradient": gradient,
        })}
        .disabled=${this.stateObj.state === UNAVAILABLE}
        .unit=${DOMAIN_ATTRIBUTES_UNITS.light.color_temp_kelvin}
        .locale=${this._i18n.locale}
      >
      </ha-control-slider>
    `;
  }

  private _generateTemperatureGradient = memoizeOne(
    (min: number, max: number) => generateColorTemperatureGradient(min, max)
  );

  private get _kelvin(): number | undefined {
    const value =
      this._requests.request ?? lightControlValue(this.stateObj, "color_temp");
    return value && "color_temp_kelvin" in value
      ? value.color_temp_kelvin
      : undefined;
  }

  public willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (changedProps.has("stateObj") && this.stateObj) {
      this._requests.stateChanged(this.stateObj, changedProps.get("stateObj"));
    }
  }

  private _ctColorCursorMoved(ev: HASSDomEvent<HASSDomEvents["slider-moved"]>) {
    const ct = ev.detail.value;
    if (ct === undefined) {
      this._requests.setDrag(undefined);
      return;
    }
    const { drag } = this._requests;
    if (drag && "color_temp_kelvin" in drag && drag.color_temp_kelvin === ct) {
      return;
    }
    const color = { color_temp_kelvin: ct };
    this._requests.setDrag(color, () => this._applyColor(color));
  }

  private _ctColorChanged(ev: HASSDomEvent<HASSDomEvents["value-changed"]>) {
    const ct = ev.detail.value;
    if (typeof ct !== "number" || isNaN(ct)) {
      return;
    }
    const color = { color_temp_kelvin: ct };
    this._requests.send(color, this.stateObj, () => this._applyColor(color));
  }

  private _applyColor(color: LightColor) {
    fireEvent(this, "color-changed", color);
    return this._api.callService("light", "turn_on", {
      entity_id: this.stateObj.entity_id,
      ...color,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        :host {
          display: flex;
          flex-direction: column;
        }

        ha-control-slider {
          height: 45vh;
          max-height: 320px;
          min-height: 200px;
          --control-slider-thickness: 130px;
          --control-slider-border-radius: var(--ha-border-radius-6xl);
          --control-slider-color: var(--primary-color);
          --control-slider-background: linear-gradient(
            to bottom,
            var(--gradient)
          );
          --control-slider-tooltip-font-size: var(--ha-font-size-xl);
          --control-slider-background-opacity: 1;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "light-color-temp-picker": LightColorTempPicker;
  }
}
